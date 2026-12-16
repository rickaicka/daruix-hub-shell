import { Component, Inject, OnDestroy, OnInit, TemplateRef, ViewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { describe, expect, it } from 'vitest';
import { compactBreadcrumb, PageHeaderComponent } from './page-header.component';
import { PageHeaderRegistry } from './page-header.registry';
import { HUB_PAGE_HEADER_PORT, type HubPageHeaderPort } from './page-header.port';

@Component({ standalone: true, imports: [PageHeaderComponent, RouterOutlet],
  providers: [PageHeaderRegistry, { provide: HUB_PAGE_HEADER_PORT, useExisting: PageHeaderRegistry }],
  template: `<drx-page-header title="Planilha" /><router-outlet />` })
class TestShell {}

@Component({ standalone: true, template: `<ng-template #actions><button data-test="action" (click)="clicked = true">Nova planilha</button></ng-template><span data-test="remote-state">{{ clicked }}</span>` })
class TestRemote implements OnInit, OnDestroy {
  @ViewChild('actions', { static: true }) actions!: TemplateRef<unknown>;
  clicked = false;
  private dispose?: () => void;
  // A separately compiled MFE uses the same string key, not a copied class identity.
  constructor(@Inject('daruix.hub.page-header.v1') private readonly port: HubPageHeaderPort) {}
  ngOnInit(): void { this.dispose = this.port.registerTemplate('actions', this.actions); }
  ngOnDestroy(): void { this.dispose?.(); }
}
@Component({ standalone: true, template: 'Outra página' })
class OtherPage {}

describe('Unified page header / router outlet', () => {
  it('renders remote actions in the host, preserves bindings and removes actions on navigation', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'hub', component: TestShell, children: [
      { path: 'planilha', component: TestRemote }, { path: 'outra', component: OtherPage }
    ] }])] });
    const harness = await RouterTestingHarness.create('/hub/planilha');
    await harness.fixture.whenStable(); harness.detectChanges();
    const root = harness.fixture.nativeElement as HTMLElement;
    const action = root.querySelector<HTMLButtonElement>('drx-page-header [data-test="action"]');
    expect(action).not.toBeNull();
    action!.click(); await harness.fixture.whenStable(); harness.detectChanges();
    expect(root.querySelector('[data-test="remote-state"]')?.textContent).toBe('true');
    await harness.navigateByUrl('/hub/outra');
    await harness.fixture.whenStable(); harness.detectChanges();
    expect(root.querySelector('drx-page-header [data-test="action"]')).toBeNull();
  });
});


describe('Compact breadcrumb', () => {
  const items = [{ label: 'Hub', route: '/hub/dashboard' }, { label: 'Memorando de Remessas', route: '/hub/remessas' }, { label: 'Memorando de Remessas' }];
  it('does not repeat the heading and does not mutate the backend path', () => {
    expect(compactBreadcrumb(items, 'Memorando de Remessas')).toEqual([items[0]]);
    expect(items.length).toBe(3);
  });
  it('keeps the parent path for a different heading', () => {
    expect(compactBreadcrumb(items, 'Novo documento')).toEqual(items.slice(0, 2));
  });
  it('keeps distinct parent labels and their routes', () => {
    const path = [{ label: 'Hub', route: '/hub/dashboard' }, { label: 'Gestão Administrativa', route: '/hub/cadastros' }, { label: 'Controles' }, { label: 'Planilha de Orçamentos' }];
    expect(compactBreadcrumb(path, 'Planilha de Orçamentos')).toEqual(path.slice(0, 3));
  });
  it('handles a heading-only path and an empty path', () => {
    expect(compactBreadcrumb([{ label: 'Obras' }], 'Obras')).toEqual([]);
    expect(compactBreadcrumb([], '')).toEqual([]);
  });
});

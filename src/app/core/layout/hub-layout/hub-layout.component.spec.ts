import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, PRIMARY_OUTLET, type ActivatedRouteSnapshot } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { AuthStore } from '../../auth/store/auth.store';
import { ViewportStore } from '../../device/viewport.store';
import { HubLayoutComponent, resolveHubBackTarget, resolvePageHeaderVisibility } from './hub-layout.component';

describe('HubLayoutComponent', () => {
  let component: HubLayoutComponent;
  let fixture: ComponentFixture<HubLayoutComponent>;

  const usuario = signal<any>({
    nome: 'Usuário de teste',
    permissoes: [],
    modulos: [
      {
        slug: 'gestao-administrativa',
        nome: 'Gestão Administrativa',
        icone: 'settings',
        modulo_slug: 'gestao-administrativa',
        desktop_enabled: true,
        children: [
          {
            slug: 'cadastros',
            nome: 'Cadastros',
            icone: 'folder-kanban',
            children: [
              {
                slug: 'cadastro-propostas',
                nome: 'Cadastro de Propostas',
                icone: 'file-plus-2',
                modulo_slug: 'gestao-administrativa',
                rota: 'cadastro-propostas',
                desktop_enabled: true
              }
            ]
          }
        ]
      }
    ]
  });

  const authStoreMock = {
    usuario,
    syncFromSession(): void {},
    isLoggedIn(): boolean {
      return true;
    },
    logout(): void {}
  };

  const viewportStoreMock = {
    isMobile: signal(false),
    isDesktop: signal(true)
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HubLayoutComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: authStoreMock
        },
        {
          provide: ViewportStore,
          useValue: viewportStoreMock
        }
      ]
    })
      .overrideComponent(HubLayoutComponent, {
        set: {
          template: '',
          imports: []
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(HubLayoutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('deve ser criado', () => {
    expect(component).toBeTruthy();
  });

  it('deve adaptar módulo, categoria e feature para o sidebar', () => {
    const module = component.sidebarItems()[0]!;
    const category = module.categories[0]!;
    const feature = category.features[0]!;

    expect(module.id).toBe('gestao-administrativa');
    expect(module.label).toBe('Gestão Administrativa');
    expect(module.icon).toBe('settings');
    expect(module.route).toBe('/hub/gestao-administrativa');

    expect(category.id).toBe(
      'gestao-administrativa:cadastros'
    );
    expect(category.label).toBe('Cadastros');
    expect(category.icon).toBe('folder-kanban');

    expect(feature.id).toBe(
      'gestao-administrativa:cadastros:cadastro-propostas'
    );
    expect(feature.icon).toBe('file-plus-2');
    expect(feature.route).toBe(
      '/hub/gestao-administrativa/cadastro-propostas'
    );
  });
});


describe('Cabeçalho automático por rota', () => {
  const node = (data: Record<string, unknown> = {}, children: ActivatedRouteSnapshot[] = [], outlet = PRIMARY_OUTLET): ActivatedRouteSnapshot =>
    ({ data, children, outlet } as unknown as ActivatedRouteSnapshot);

  it('exibe por padrão e oculta quando a rota principal solicita', () => {
    expect(resolvePageHeaderVisibility(node({}, [node()]))).toBe(true);
    expect(resolvePageHeaderVisibility(node({}, [node({}, [node({ showPageHeader: false })])]))).toBe(false);
  });

  it('permite sobrescrever a configuração e ignora outlets auxiliares', () => {
    expect(resolvePageHeaderVisibility(node({ showPageHeader: false }, [node({ showPageHeader: true })]))).toBe(true);
    expect(resolvePageHeaderVisibility(node({}, [node({ showPageHeader: false }, [], 'aux'), node()]))).toBe(true);
  });
});


describe('resolveHubBackTarget', () => {
  it('returns the module or dashboard for listing routes', () => {
    expect(resolveHubBackTarget('/hub/gestao-administrativa/cadastro-clientes')).toBe('/hub/gestao-administrativa');
    expect(resolveHubBackTarget('/hub/obras/mapas-cotacao')).toBe('/hub/obras');
    expect(resolveHubBackTarget('/hub/remessas/lista')).toBe('/hub/dashboard');
    expect(resolveHubBackTarget('/hub/ordens-compra/todas?status=OPEN')).toBe('/hub/dashboard');
  });
  it('delegates form navigation to the feature, including query editors', () => {
    for (const url of ['/hub/gestao-administrativa/cadastro-clientes?clientId=3',
      '/hub/obras/composicao-servicos?nova=1', '/hub/obras/mapas-cotacao?mapa=2',
      '/hub/ordens-compra/todas/3', '/hub/remessas/novo-memorando',
      '/hub/gestao-administrativa/planilha-orcamento?id=3', '/hub/gestao-administrativa/requisicao-materiais?rm=1']) {
      expect(resolveHubBackTarget(url)).toBeNull();
    }
  });
  it('does not show a return button on dashboard, login or external portal', () => {
    for (const url of ['/hub/dashboard', '/login', '/hub/obras/leilao-reverso?convite=1']) expect(resolveHubBackTarget(url)).toBeNull();
  });
});

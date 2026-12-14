import { Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ButtonComponent, DrxBreadcrumbComponent, type DrxBreadcrumbItem } from '@daruix/hub-ui';
import { PageHeaderRegistry } from './page-header.registry';

@Component({
  selector: 'drx-page-header', standalone: true,
  imports: [ButtonComponent, DrxBreadcrumbComponent, NgTemplateOutlet],
  templateUrl: './page-header.component.html', styleUrl: './page-header.component.scss'
})
export class PageHeaderComponent {
  readonly breadcrumb = input<readonly DrxBreadcrumbItem[]>([]);
  readonly compact = input(false);
  readonly title = input('');
  readonly subtitle = input('');
  readonly showTitle = input(true);
  readonly fallbackBack = input(false);
  readonly backRequested = output<void>();
  readonly state = inject(PageHeaderRegistry).state;
  // Keep the desktop path intact. On mobile the visible heading already
  // identifies the current page; remove its duplicate trailing breadcrumb.
  readonly displayBreadcrumb = computed(() => {
    const items = this.breadcrumb();
    if (!this.compact()) return items;
    const hasDefaultTitle = !this.state().identity && this.showTitle() && !!this.title();
    return compactBreadcrumb(items, hasDefaultTitle ? this.title() : '');
  });
  readonly breadcrumbText = computed(() => this.displayBreadcrumb().map(item => item.label).join(' / '));
  readonly hasBack = computed(() => !!this.state().back || this.fallbackBack());
  readonly visible = computed(() => this.breadcrumb().length > 0 || this.hasBack() || !!this.state().identity || this.state().actions.length > 0 || (this.showTitle() && !!this.title()));
  back(): void {
    const action = this.state().back;
    if (action) { if (!action.disabled()) action.run(); }
    else this.backRequested.emit();
  }
}

/** A compact path keeps parent links and never repeats the visible page heading. */
export function compactBreadcrumb(items: readonly DrxBreadcrumbItem[], heading: string): readonly DrxBreadcrumbItem[] {
  const result = [...items];
  const normalize = (value: string) => value.trim().toLocaleLowerCase('pt-BR');
  if (heading) {
    while (result.length > 1 && normalize(result.at(-1)!.label) === normalize(heading)) result.pop();
    if (result.length === 1 && normalize(result[0].label) === normalize(heading)) result.pop();
  }
  return result.filter((item, index) => index === 0 || normalize(item.label) !== normalize(result[index - 1].label));
}

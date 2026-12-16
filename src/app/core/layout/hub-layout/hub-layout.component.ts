import {
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  signal
} from '@angular/core';
import {
  NavigationEnd,
  PRIMARY_OUTLET,
  type ActivatedRouteSnapshot,
  Router,
  RouterOutlet
} from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonContent } from '@ionic/angular/standalone';
import { filter } from 'rxjs';

import {
  DrxSidebarComponent,
  DrxSidebarFeature,
  DrxSidebarModule,
  DrxSidebarSelection,
  type DrxBreadcrumbItem
} from '@daruix/hub-ui';

import { PageHeaderComponent } from '../../../shared/page-header/page-header.component';
import { PageHeaderRegistry } from '../../../shared/page-header/page-header.registry';
import { HUB_PAGE_HEADER_PORT } from '../../../shared/page-header/page-header.port';

import { AuthStore } from '../../auth/store/auth.store';
import { ViewportStore } from '../../device/viewport.store';
import { HubIconComponent } from '../../icons/hub-icon.component';
import { DrxHubHeaderComponent } from '../../../shared/drx-hub-header/drx-hub-header.component';

/** Retorno das páginas de listagem/entrada; editores tratam o próprio fluxo. */
export function resolveHubBackTarget(url: string): string | null {
  const [rawPath, query = ''] = url.split('#')[0].split('?');
  const path = rawPath.replace(/\/+$/, '');
  const params = new URLSearchParams(query);
  if (path === '/hub/gestao-administrativa/cadastro-clientes' && (Number.isInteger(Number(params.get('clientId'))) && Number(params.get('clientId')) > 0 || params.get('nova') === '1')) return null;
  if (path === '/hub/obras/composicao-servicos' && (Number.isInteger(Number(params.get('compositionId'))) && Number(params.get('compositionId')) > 0 || params.get('nova') === '1')) return null;
  if (path === '/hub/obras/mapas-cotacao' && /^\d+$/.test(params.get('mapa') ?? '')) return null;
  const parent: Record<string, string> = {
    '/hub/gestao-administrativa': '/hub/dashboard',
    '/hub/obras': '/hub/dashboard',
    '/hub/remessas/lista': '/hub/dashboard',
    '/hub/ordens-compra/todas': '/hub/dashboard',
    '/hub/ordens-compra/ordens-compra-cadastro': '/hub/dashboard',
    '/hub/gestao-administrativa/cadastro-propostas': '/hub/gestao-administrativa',
    '/hub/gestao-administrativa/cadastro-clientes': '/hub/gestao-administrativa',
    '/hub/gestao-administrativa/fornecedores-cotacao': '/hub/gestao-administrativa',
    '/hub/gestao-administrativa/contratos-mao-de-obra': '/hub/gestao-administrativa',
    '/hub/obras/composicao-servicos': '/hub/obras',
    '/hub/obras/mapas-cotacao': '/hub/obras',
  };
  return parent[path] ?? null;
}

export function resolvePageHeaderVisibility(root: ActivatedRouteSnapshot): boolean {
  let visible = true;
  let route: ActivatedRouteSnapshot | undefined = root;
  while (route) {
    const configured = route.data['showPageHeader'];
    if (typeof configured === 'boolean') visible = configured;
    route = route.children.find(child => child.outlet === PRIMARY_OUTLET);
  }
  return visible;
}

@Component({
  selector: 'app-hub-layout',
  standalone: true,
  providers: [PageHeaderRegistry, { provide: HUB_PAGE_HEADER_PORT, useExisting: PageHeaderRegistry }],
  imports: [
    RouterOutlet,
    PageHeaderComponent,
    DrxHubHeaderComponent,
    HubIconComponent,
    DrxSidebarComponent,
    IonContent
  ],
  templateUrl: './hub-layout.component.html',
  styleUrl: './hub-layout.component.scss'
})
export class HubLayoutComponent {
  readonly authStore = inject(AuthStore);
  readonly viewportStore = inject(ViewportStore);

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sessionSynced = signal(false);

  readonly usuario = this.authStore.usuario;
  readonly isMobile = this.viewportStore.isMobile;
  readonly isDesktop = this.viewportStore.isDesktop;

  readonly sidebarCollapsed = signal(false);
  readonly expandedGroups = signal<Record<string, boolean>>({});
  readonly mobileMenuOpen = signal(false);

  readonly backTarget = signal(resolveHubBackTarget(this.router.url));

  goBack(): void {
    const target = this.backTarget();
    if (target) void this.router.navigateByUrl(target);
  }

  readonly currentUrl = signal(
    this.normalizeRoute(this.router.url)
  );

  readonly showPageHeader = signal(
    resolvePageHeaderVisibility(this.router.routerState.snapshot.root)
  );

  readonly modulos = computed(() =>
    this.authStore.usuario()?.modulos ?? []
  );

  readonly desktopModulos = computed(() =>
    this.modulos().filter(
      (modulo: any) => modulo.desktop_enabled !== false
    )
  );

  readonly mobileModulos = computed(() =>
    this.modulos().filter((modulo: any) =>
      this.isVisibleOnMobile(modulo)
    )
  );

  /**
   * Adapta o contrato retornado pelo BFF ao contrato estável do Design System.
   *
   * Estrutura final:
   * módulo -> categoria -> feature.
   */
  readonly sidebarItems = computed<readonly DrxSidebarModule[]>(() =>
    this.desktopModulos().map((module: any, moduleIndex: number) =>
      this.toSidebarModule(module, moduleIndex)
    )
  );

  /** Resolve os rótulos a partir dos módulos/recursos devolvidos pelo BFF. */
  readonly pageBreadcrumb = computed<readonly DrxBreadcrumbItem[]>(() => {
    const current = this.currentUrl();
    if (current === '/hub' || current === '/hub/dashboard') return [];
    type Match = { depth: number; length: number; items: DrxBreadcrumbItem[] };
    const matchState: { best: Match | null } = { best: null };
    const consider = (route: string | undefined, items: DrxBreadcrumbItem[], depth: number) => {
      if (!route) return;
      const normalized = this.normalizeRoute(route);
      if (current !== normalized && !current.startsWith(`${normalized}/`)) return;
      if (!matchState.best || normalized.length > matchState.best.length || (normalized.length === matchState.best.length && depth > matchState.best.depth)) {
        matchState.best = { depth, length: normalized.length, items };
      }
    };
    for (const module of this.sidebarItems()) {
      const moduleItem: DrxBreadcrumbItem = { label: module.label, route: module.route };
      consider(module.route, [moduleItem], 1);
      for (const category of module.categories ?? []) {
        const categoryItem: DrxBreadcrumbItem = { label: category.label };
        for (const feature of category.features ?? []) {
          consider(feature.route, [moduleItem, ...(category.id.endsWith(':general') ? [] : [categoryItem]), { label: feature.label, route: feature.route }], 3);
        }
      }
    }
    const selected = matchState.best;
    if (!selected) return [];
    return [{ label: 'Hub', route: '/hub/dashboard' }, ...selected.items.map((item, index) => index === selected.items.length - 1 ? { label: item.label } : item)];
  });

  readonly pageTitle = computed(() => this.pageBreadcrumb().at(-1)?.label ?? '');

  /**
   * Usa a mesma resolução de rotas da sidebar/breadcrumb para localizar
   * a funcionalidade original no payload da sessão do Hub.
   * Não cria descrições locais: o texto sempre vem do backend.
   */
  readonly pageSubtitle = computed(() => {
    const current = this.currentUrl();
    let matchedLength = -1;
    let description = '';

    const consider = (node: any, routeValue: string): void => {
      if (!routeValue) return;
      const route = this.normalizeRoute(routeValue);
      if (current !== route && !current.startsWith(`${route}/`)) return;
      if (route.length <= matchedLength) return;
      matchedLength = route.length;
      const value =
        node?.descricao ??
        node?.descricao_pagina ??
        node?.description ??
        node?.page_description ??
        node?.subtitulo;
      description = typeof value === 'string' ? value.trim() : '';
    };

    for (const module of this.modulos()) {
      const moduleBase = this.resolveModuleBaseRoute(module);
      consider(module, moduleBase);

      // A hierarquia do Hub é módulo -> categoria -> funcionalidade.
      // A rota da funcionalidade é sempre resolvida contra a rota do módulo,
      // exatamente como em toSidebarFeature().
      const visit = (nodes: any[]): void => {
        for (const node of nodes) {
          const explicit = this.explicitRoute(node);
          if (explicit) {
            consider(node, this.resolveFeatureRoute(explicit, moduleBase));
          }
          const children = this.moduleChildren(node);
          if (children.length) visit(children);
        }
      };

      visit(this.moduleChildren(module));
    }

    return description;
  });

  constructor() {
    this.authStore.syncFromSession();
    this.sessionSynced.set(true);

    this.router.events
      .pipe(
        filter(
          (event): event is NavigationEnd =>
            event instanceof NavigationEnd
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(event => {
        this.backTarget.set(resolveHubBackTarget(event.urlAfterRedirects));
        this.currentUrl.set(
          this.normalizeRoute(event.urlAfterRedirects)
        );
        this.showPageHeader.set(
          resolvePageHeaderVisibility(this.router.routerState.snapshot.root)
        );
      });

    effect(() => {
      if (!this.sessionSynced()) {
        return;
      }

      if (!this.authStore.isLoggedIn()) {
        void this.router.navigate(['/login']);
      }
    });
  }

  logout(): void {
    this.authStore.logout();
  }

  toggleSidebar(): void {
    this.sidebarCollapsed.update(value => !value);
  }

  handleSidebarSelection(
    selection: DrxSidebarSelection
  ): void {
    this.navigateRoute(selection.route);
  }

  moduleChildren(modulo: any): any[] {
    return (
      modulo?.children ??
      modulo?.submodulos ??
      modulo?.submodules ??
      modulo?.modulos ??
      []
    );
  }

  moduleName(modulo: any): string {
    return (
      modulo?.nome ??
      modulo?.name ??
      modulo?.label ??
      modulo?.slug ??
      'Item'
    );
  }

  moduleIcon(modulo: any): string {
    return (
      this.explicitIcon(modulo) ??
      modulo?.slug ??
      'square'
    );
  }

  moduleRoute(modulo: any): string {
    return (
      this.explicitRoute(modulo) ||
      modulo?.modulo_slug ||
      ''
    );
  }

  isActiveModule(modulo: any): boolean {
    const route = this.moduleRoute(modulo);
    const currentUrl = this.currentUrl();

    if (route) {
      const targetRoute = this.normalizeRoute(
        this.buildHubRoute(route)
      );

      if (
        currentUrl === targetRoute ||
        currentUrl.startsWith(`${targetRoute}/`)
      ) {
        return true;
      }
    }

    return this.moduleChildren(modulo).some(child =>
      this.isActiveModule(child)
    );
  }

  navigateRoute(route: string): void {
    const targetRoute = this.buildHubRoute(route);

    if (!targetRoute) {
      return;
    }

    void this.router.navigateByUrl(targetRoute);
  }

  openMobileMenu(): void {
    this.mobileMenuOpen.set(true);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(value => !value);
  }

  toggleGroup(slug: string): void {
    this.expandedGroups.update(groups => ({
      ...groups,
      [slug]: !(groups[slug] ?? true)
    }));
  }

  isGroupOpen(slug: string): boolean {
    return this.expandedGroups()[slug] ?? true;
  }

  handleMobileModuleClick(modulo: any): void {
    const children = this.mobileChildren(modulo);

    if (children.length > 0) {
      this.toggleGroup(this.moduleKey(modulo));
      return;
    }

    this.navigateMobileMenuItem(modulo);
  }

  navigateMobileMenuItem(item: any): void {
    const route = this.moduleRoute(item);

    if (!route) {
      return;
    }

    this.closeMobileMenu();
    this.navigateRoute(route);
  }

  mobileChildren(modulo: any): any[] {
    return this.moduleChildren(modulo).filter(child =>
      this.isVisibleOnMobile(child)
    );
  }

  isVisibleOnMobile(modulo: any): boolean {
    const children = this.moduleChildren(modulo);
    const hasVisibleChild = children.some(child =>
      this.isVisibleOnMobile(child)
    );

    return (
      hasVisibleChild ||
      (modulo?.mobile_enabled && !modulo?.legacy_enabled)
    );
  }

  moduleAvailabilityLabel(modulo: any): string {
    if (modulo?.legacy_enabled === true) {
      return 'legado';
    }

    if (modulo?.mobile_enabled !== false) {
      return 'mobile';
    }

    return 'web';
  }

  isRouteActive(route: string): boolean {
    const currentRoute = this.currentUrl();
    const targetRoute = this.normalizeRoute(
      this.buildHubRoute(route)
    );

    return (
      currentRoute === targetRoute ||
      currentRoute.startsWith(`${targetRoute}/`)
    );
  }

  moduleKey(modulo: any): string {
    return String(
      modulo?.slug ??
      modulo?.id ??
      modulo?.modulo_slug ??
      modulo?.rota ??
      modulo?.route ??
      this.moduleName(modulo)
    );
  }

  private toSidebarModule(
    module: any,
    moduleIndex: number
  ): DrxSidebarModule {
    const moduleId = this.nodeId(
      module,
      `module-${moduleIndex}`
    );
    const children = this.moduleChildren(module).filter(
      child => child?.desktop_enabled !== false
    );

    const categories: Array<{
      id: string;
      label: string;
      icon?: string;
      features: readonly DrxSidebarFeature[];
    }> = [];
    const directFeatures: DrxSidebarFeature[] = [];
    const moduleBaseRoute = this.resolveModuleBaseRoute(module);

    children.forEach((child, categoryIndex) => {
      const grandchildren = this.moduleChildren(child).filter(
        feature => feature?.desktop_enabled !== false
      );

      if (grandchildren.length === 0) {
        const directFeature = this.toSidebarFeature(
          child,
          moduleId,
          'general',
          categoryIndex,
          moduleBaseRoute
        );

        if (directFeature) {
          directFeatures.push(directFeature);
        }

        return;
      }

      const categoryId = this.nodeId(
        child,
        `category-${categoryIndex}`
      );
      const features = grandchildren
        .map((feature, featureIndex) =>
          this.toSidebarFeature(
            feature,
            moduleId,
            categoryId,
            featureIndex,
            moduleBaseRoute
          )
        )
        .filter(
          (feature): feature is DrxSidebarFeature =>
            feature !== null
        );

      if (features.length > 0) {
        categories.push({
          id: `${moduleId}:${categoryId}`,
          label: this.moduleName(child),
          icon: this.explicitIcon(child),
          features
        });
      }
    });

    if (directFeatures.length > 0) {
      categories.unshift({
        id: `${moduleId}:general`,
        label: 'Geral',
        features: directFeatures
      });
    }

    return {
      id: moduleId,
      label: this.moduleName(module),
      icon: this.moduleIcon(module),
      route: moduleBaseRoute || undefined,
      categories
    };
  }

  private toSidebarFeature(
    feature: any,
    moduleId: string,
    categoryId: string,
    featureIndex: number,
    moduleBaseRoute: string
  ): DrxSidebarFeature | null {
    // Uma feature nunca pode usar `modulo_slug` como rota. Esse campo
    // identifica o MFE/módulo proprietário, não a tela final.
    const explicitRoute = this.explicitRoute(feature);

    if (!explicitRoute) {
      return null;
    }

    const featureId = this.nodeId(
      feature,
      `feature-${featureIndex}`
    );

    return {
      id: `${moduleId}:${categoryId}:${featureId}`,
      label: this.moduleName(feature),
      icon: this.explicitIcon(feature),
      route: this.resolveFeatureRoute(
        explicitRoute,
        moduleBaseRoute
      ),
      disabled: feature?.desktop_enabled === false
    };
  }

  private nodeId(node: any, fallback: string): string {
    return String(
      node?.slug ??
      node?.id ??
      node?.modulo_slug ??
      node?.rota ??
      node?.route ??
      fallback
    );
  }

  private explicitIcon(node: any): string | undefined {
    const icon =
      node?.icone ??
      node?.icon ??
      node?.icone_nome ??
      node?.icon_name;

    if (typeof icon !== 'string' || !icon.trim()) {
      return undefined;
    }

    return icon.trim();
  }

  private explicitRoute(node: any): string {
    const route =
      node?.rota ??
      node?.route ??
      node?.url ??
      node?.path ??
      node?.caminho ??
      node?.modulo_rota;

    if (typeof route !== 'string') {
      return '';
    }

    return route.trim();
  }

  private resolveModuleBaseRoute(module: any): string {
    const route =
      this.explicitRoute(module) ||
      (typeof module?.modulo_slug === 'string'
        ? module.modulo_slug.trim()
        : '');

    return route ? this.buildHubRoute(route) : '';
  }

  private resolveFeatureRoute(
    featureRoute: string,
    moduleBaseRoute: string
  ): string {
    if (featureRoute.startsWith('/hub')) {
      return this.normalizeRoute(featureRoute);
    }

    if (
      featureRoute === 'hub' ||
      featureRoute.startsWith('hub/')
    ) {
      return this.buildHubRoute(featureRoute);
    }

    const isRootRelative = featureRoute.startsWith('/');
    const cleanFeatureRoute = featureRoute.replace(/^\/+/, '');

    if (!moduleBaseRoute) {
      return this.buildHubRoute(cleanFeatureRoute);
    }

    const cleanModuleRoute = moduleBaseRoute.replace(
      /^\/hub\/?/,
      ''
    );

    if (
      cleanFeatureRoute === cleanModuleRoute ||
      cleanFeatureRoute.startsWith(`${cleanModuleRoute}/`) ||
      isRootRelative
    ) {
      return this.buildHubRoute(cleanFeatureRoute);
    }

    return `${this.normalizeRoute(moduleBaseRoute)}/${cleanFeatureRoute}`;
  }

  private buildHubRoute(route: string): string {
    if (!route) {
      return '/hub';
    }

    const normalizedInput = route.trim();

    if (normalizedInput.startsWith('/hub')) {
      return this.normalizeRoute(normalizedInput);
    }

    if (
      normalizedInput === 'hub' ||
      normalizedInput.startsWith('hub/')
    ) {
      return this.normalizeRoute(`/${normalizedInput}`);
    }

    const cleanRoute = normalizedInput.replace(/^\/+/, '');

    if (!cleanRoute) {
      return '/hub';
    }

    return `/hub/${cleanRoute}`;
  }

  private normalizeRoute(route: string): string {
    const cleanRoute = route
      .split('?')[0]
      .split('#')[0]
      .replace(/\/+$/, '');

    return cleanRoute || '/';
  }
}

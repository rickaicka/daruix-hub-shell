import { HomolBannerComponent } from '../homol-banner/homol-banner.component';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild
} from '@angular/core';
import {
  NavigationEnd,
  Router
} from '@angular/router';
import { toSignal, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  filter,
  map,
  startWith
} from 'rxjs';

import {
  LucideBell,
  LucideChevronDown,
  LucideMenu,
  LucideUser
} from '@lucide/angular';

import {
  HubModulo,
  HubUser
} from '@daruix/hub-auth';
import { DatePipe } from '@angular/common';
import {HubIconComponent} from '@daruix/hub-ui';
import { HubNotificationsService, type HubNotification } from './hub-notifications.service';
import { interval, of, switchMap, catchError } from 'rxjs';

@Component({
  selector: 'app-drx-hub-header',
  standalone: true,
  imports: [
    HomolBannerComponent,
    LucideMenu,
    LucideBell,
    LucideUser,
    LucideChevronDown,
    HubIconComponent,
    DatePipe
  ],
  templateUrl: './drx-hub-header.component.html',
  styleUrl: './drx-hub-header.component.scss'
})
export class DrxHubHeaderComponent {
  private readonly router = inject(Router);
  private readonly notificationsApi = inject(HubNotificationsService);
  private readonly destroyRef = inject(DestroyRef);
  readonly notifications = signal<HubNotification[]>([]);
  readonly unreadCount = signal(0);
  readonly notificationsOpen = signal(false);
  readonly notificationsError = signal(false);

  constructor() {
    interval(30000).pipe(startWith(0), switchMap(() => this.notificationsApi.list().pipe(catchError(() => {
      this.notificationsError.set(true);
      return of(null);
    }))), takeUntilDestroyed(this.destroyRef)).subscribe(data => {
      if (!data) return;
      this.notificationsError.set(false);
      this.notifications.set(data.results);
      this.unreadCount.set(data.unread);
    });
  }

  toggleNotifications(): void {
    this.notificationsOpen.update(value => !value);
    if (this.notificationsOpen()) this.refreshNotifications();
  }
  refreshNotifications(): void {
    this.notificationsApi.list().subscribe({
      next: data => { this.notificationsError.set(false); this.notifications.set(data.results); this.unreadCount.set(data.unread); },
      error: () => this.notificationsError.set(true),
    });
  }
  /** Corrige o caminho legado usado pelas notificações do BFF. */
  private notificationDestination(route: string): string | null {
    if (!route?.startsWith('/hub/')) return null;

    const legacyRmPath = '/hub/obras/requisicao-materiais';
    const rmPath = '/hub/gestao-administrativa/requisicao-materiais';
    const [beforeHash, hash] = route.split('#', 2);
    const [pathname, query = ''] = beforeHash.split('?', 2);
    const match = new RegExp(`^(?:${legacyRmPath}|${rmPath})(?:/(\\d+))?/?$`).exec(pathname);
    if (!match) return route;

    const params = new URLSearchParams(query);
    const id = params.get('rm') ?? params.get('revision') ?? params.get('id') ?? match[1];
    if (id != null) {
      if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) return null;
      params.delete('revision');
      params.delete('id');
      params.set('rm', id);
    }
    const suffix = params.toString();
    return `${rmPath}${suffix ? '?' + suffix : ''}${hash ? '#' + hash : ''}`;
  }

  /** Notificações antigas não incluíam o ID da revisão na rota. */
  private async resolveNotificationDestination(notice: HubNotification): Promise<string | null> {
    const destination = this.notificationDestination(notice.route);
    if (!destination) return null;
    const rmPath = '/hub/gestao-administrativa/requisicao-materiais';
    if (destination.split(/[?#]/, 1)[0] !== rmPath) return destination;

    const params = new URLSearchParams(destination.split('?')[1]?.split('#')[0] ?? '');
    if (params.has('rm')) return destination;

    const number = /\bRM(?:-PC|-)?\d{5}-\d{3}\b/i.exec(notice.message)?.[0]
      ?? /\bRM(?:-PC|-)?\d{5}-\d{3}\b/i.exec(notice.title)?.[0];
    if (!number) {
      console.error('Notificação de RM sem ID nem número:', notice);
      return null;
    }

    const id = await this.notificationsApi.findRmRevisionId(number);
    if (id == null) {
      console.error('Não foi possível localizar a revisão da RM:', number, notice);
      return null;
    }
    params.set('rm', String(id));
    return `${rmPath}?${params.toString()}`;
  }

  async openNotification(notice: HubNotification): Promise<void> {
    try {
      const destination = await this.resolveNotificationDestination(notice);
      if (!destination) {
        this.notificationsError.set(true);
        return;
      }
      const navigated = await this.router.navigateByUrl(destination);
      if (!navigated || !this.router.url.startsWith(destination.split('?')[0])) {
        console.error('Navegação para a notificação não concluída:', destination, this.router.url);
        return;
      }
      this.notificationsOpen.set(false);
      this.notificationsApi.markRead(notice.id)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: () => this.refreshNotifications(), error: error => console.error('Falha ao marcar notificação como lida:', error) });
    } catch (error) {
      console.error('Erro ao abrir notificação:', notice, error);
      this.notificationsError.set(true);
    }
  }

  userLogged = input<HubUser | null>();
  isMobile = input<boolean>(false);
  modulos = input<HubModulo[]>([]);
  sidebarCollapsed = input<boolean>(false);

  menuToggle = output<void>();
  readonly logoutSelected = output<void>();
  readonly userMenuOpen = signal(false);
  private readonly userMenu = viewChild<ElementRef<HTMLElement>>('userMenu');
  private readonly userMenuTrigger = viewChild<ElementRef<HTMLButtonElement>>('userMenuTrigger');

  toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
  }

  selectLogout(): void {
    this.userMenuOpen.set(false);
    this.logoutSelected.emit();
  }

  @HostListener('document:click', ['$event'])
  closeUserMenuOnOutsideClick(event: MouseEvent): void {
    const container = this.userMenu()?.nativeElement;
    if (this.userMenuOpen() && container && !container.contains(event.target as Node)) {
      this.userMenuOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  closeUserMenuOnEscape(): void {
    this.notificationsOpen.set(false);
    if (this.userMenuOpen()) {
      this.userMenuOpen.set(false);
      this.userMenuTrigger()?.nativeElement.focus();
    }
  }

  closeUserMenuOnFocusOut(event: FocusEvent): void {
    const container = this.userMenu()?.nativeElement;
    if (container && !container.contains(event.relatedTarget as Node | null)) {
      this.userMenuOpen.set(false);
    }
  }


  /**
   * Rotas em que a apresentação do usuário deve aparecer.
   *
   * As variações permitem que o componente continue funcionando
   * caso o dashboard seja registrado como /dashboard ou /hub/dashboard.
   */
  private readonly mobileWelcomeRoutes = new Set<string>([
    '/',
    '/hub',
    '/dashboard',
    '/hub/dashboard'
  ]);

  /**
   * URL reativa do Router do Shell.
   *
   * urlAfterRedirects evita considerar uma rota anterior quando
   * houver redirecionamento.
   *
   * startWith permite que a regra funcione quando a página é
   * atualizada diretamente dentro de um MFE.
   */
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter(
        (event): event is NavigationEnd =>
          event instanceof NavigationEnd
      ),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url)
    ),
    {
      initialValue: this.router.url
    }
  );

  /**
   * A saudação aparece somente no dashboard mobile.
   */
  readonly showMobileWelcome = computed<boolean>(() => {
    if (!this.isMobile()) {
      return false;
    }

    const currentRoute = this.normalizeRoute(
      this.currentUrl()
    );

    return this.mobileWelcomeRoutes.has(
      currentRoute
    );
  });

  /**
   * Em qualquer rota diferente do dashboard, o header
   * mobile fica compacto.
   */
  readonly compactMobileHeader = computed<boolean>(() =>
    this.isMobile() &&
    !this.showMobileWelcome()
  );

  private normalizeRoute(url: string): string {
    const routeWithoutParameters = url
      .split('?')[0]
      .split('#')[0];

    const routeWithoutTrailingSlash =
      routeWithoutParameters.replace(/\/+$/, '');

    return routeWithoutTrailingSlash || '/';
  }
}

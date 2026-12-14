import { DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export function isHomolHostname(hostname: string): boolean {
  return hostname.toLowerCase() === 'homol.daruix-hub.com.br';
}

@Component({
  selector: 'app-homol-banner',
  standalone: true,
  template: `
    @if (isHomol) {
      <div class="homol-banner" role="note" aria-label="Ambiente de homologação">
        <span class="homol-banner__label">HML</span>
        <span>{{ isLocal ? 'Ambiente de homologação local' : 'Ambiente de homologação' }}</span>
      </div>
    }
  `,
  styles: [`
    :host { display: contents; }

    .homol-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 6px 10px;
      min-height: 28px;
      padding: 4px 12px;
      box-sizing: border-box;
      background: #fef3c7;
      color: #78350f;
      border-bottom: 1px solid #f59e0b;
      font-family: 'Quicksand', sans-serif;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.25;
      text-align: center;
    }

    .homol-banner__label {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 4px;
      background: #92400e;
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: .04em;
    }

    @media print {
      .homol-banner { display: none; }
    }
  `],
})
export class HomolBannerComponent {
  readonly isLocal = environment.homolLocal;
  readonly isHomol = this.isLocal || isHomolHostname(
    inject(DOCUMENT).defaultView?.location.hostname ?? '',
  );
}

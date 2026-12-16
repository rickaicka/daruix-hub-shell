import { Injectable, TemplateRef, signal } from '@angular/core';
import type { HubBackAction, HubHeaderSlot, HubPageHeaderPort } from './page-header.port';

export interface PageHeaderState {
  actions: TemplateRef<unknown>[];
  identity: TemplateRef<unknown> | null;
  back: HubBackAction | null;
}

/** Scoped to HubLayout, never shared between separate Hub instances. */
@Injectable()
export class PageHeaderRegistry implements HubPageHeaderPort {
  private readonly templates = new Map<symbol, { slot: HubHeaderSlot; template: TemplateRef<unknown> }>();
  private readonly backs = new Map<symbol, HubBackAction>();
  private pending = false;
  private readonly snapshot = signal<PageHeaderState>({ actions: [], identity: null, back: null });
  readonly state = this.snapshot.asReadonly();

  registerTemplate(slot: HubHeaderSlot, template: TemplateRef<unknown>): () => void {
    const key = Symbol(slot);
    this.templates.set(key, { slot, template });
    this.publish();
    return () => { this.templates.delete(key); this.publish(); };
  }
  registerBack(action: HubBackAction): () => void {
    const key = Symbol('back');
    this.backs.set(key, action);
    this.publish();
    return () => { this.backs.delete(key); this.publish(); };
  }
  private publish(): void {
    if (this.pending) return;
    this.pending = true;
    // Batch activation/destruction in the same navigation; do not change an
    // already checked parent view during the child's ngOnInit.
    queueMicrotask(() => {
      this.pending = false;
      const templates = [...this.templates.values()];
      this.snapshot.set({
        actions: templates.filter(x => x.slot === 'actions').map(x => x.template),
        identity: templates.filter(x => x.slot === 'identity').at(-1)?.template ?? null,
        back: [...this.backs.values()].at(-1) ?? null,
      });
    });
  }
}

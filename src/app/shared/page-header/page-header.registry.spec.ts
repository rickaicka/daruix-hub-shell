import { describe, it, expect } from 'vitest';
import { TemplateRef } from '@angular/core';
import { PageHeaderRegistry } from './page-header.registry';

describe('PageHeaderRegistry', () => {
  it('moves actions to the header and clears them on destruction', async () => {
    const registry = new PageHeaderRegistry();
    const template = {} as TemplateRef<unknown>;
    const dispose = registry.registerTemplate('actions', template);
    await Promise.resolve();
    expect(registry.state().actions).toEqual([template]);
    dispose(); await Promise.resolve();
    expect(registry.state().actions).toEqual([]);
  });
  it('prefers the active editor back action and does not leak an old one', async () => {
    const registry = new PageHeaderRegistry();
    const first = { disabled: () => false, run: () => {} };
    const second = { disabled: () => true, run: () => {} };
    const dispose = registry.registerBack(first);
    const dispose2 = registry.registerBack(second);
    dispose(); await Promise.resolve();
    expect(registry.state().back).toBe(second);
    dispose2(); await Promise.resolve();
    expect(registry.state().back).toBeNull();
  });
  it('keeps only the active identity when changing screens', async () => {
    const registry = new PageHeaderRegistry();
    const a = {} as TemplateRef<unknown>;
    const b = {} as TemplateRef<unknown>;
    const dispose = registry.registerTemplate('identity', a);
    registry.registerTemplate('identity', b); dispose(); await Promise.resolve();
    expect(registry.state().identity).toBe(b);
  });
});

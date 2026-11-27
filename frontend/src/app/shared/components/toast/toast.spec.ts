import { vi } from 'vitest';
import { ToastService } from './toast';

describe('ToastService dismissal', () => {
  let service: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new ToastService();
  });
  afterEach(() => {
    service.ngOnDestroy();
    vi.useRealTimers();
  });

  it.each(['success', 'info'] as const)('dismisses %s after three seconds', kind => {
    service.show('Mensagem', kind);
    vi.advanceTimersByTime(2999);
    expect(service.message()?.kind).toBe(kind);
    vi.advanceTimersByTime(1);
    expect(service.message()).toBeNull();
  });

  it('allows five seconds to read an error', () => {
    service.show('Falha', 'error');
    vi.advanceTimersByTime(4999);
    expect(service.message()?.text).toBe('Falha');
    vi.advanceTimersByTime(1);
    expect(service.message()).toBeNull();
  });

  it('replaces a message without letting the old timer dismiss the new one', () => {
    service.show('Primeira', 'success');
    vi.advanceTimersByTime(2900);
    service.show('Segunda', 'error');
    vi.advanceTimersByTime(100);
    expect(service.message()?.text).toBe('Segunda');
    vi.advanceTimersByTime(4899);
    expect(service.message()?.text).toBe('Segunda');
    vi.advanceTimersByTime(1);
    expect(service.message()).toBeNull();
  });

  it('cancels the pending timer on manual dismissal', () => {
    service.show('Mensagem');
    service.dismiss();
    expect(service.message()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels its timer when the root service is destroyed', () => {
    service.show('Mensagem');
    service.ngOnDestroy();
    expect(vi.getTimerCount()).toBe(0);
  });
});

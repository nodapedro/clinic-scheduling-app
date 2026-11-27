export type LayoutKind = 'public' | 'customer' | 'admin';

export interface NavigationItem {
  readonly label: string;
  readonly path: string;
  readonly fragment?: string;
}

export interface LayoutNavigation {
  readonly brandPath: string;
  readonly label: string;
  readonly items: readonly NavigationItem[];
}

// Operational destinations are guarded; navigation is selected by the shell kind.
export const layoutNavigation: Record<LayoutKind, LayoutNavigation> = {
  public: {
    brandPath: '/',
    label: 'Navegação principal',
    items: [
      { label: 'Início', path: '/', fragment: 'inicio' },
      { label: 'Serviços', path: '/', fragment: 'servicos' },
      { label: 'Sobre', path: '/', fragment: 'sobre' },
      { label: 'Entrar', path: '/login' },
    ],
  },
  customer: {
    brandPath: '/customer',
    label: 'Navegação do cliente',
    items: [
      { label: 'Meus agendamentos', path: '/customer' },
      { label: 'Agendar horário', path: '/customer/booking' },
    ],
  },
  admin: {
    brandPath: '/admin',
    label: 'Navegação administrativa',
    items: [
      { label: 'Agenda', path: '/admin' },
      { label: 'Serviços', path: '/admin/services' },
      { label: 'Expediente', path: '/admin/business-hours' },
      { label: 'Períodos bloqueados', path: '/admin/blocked-periods' },
    ],
  },
};

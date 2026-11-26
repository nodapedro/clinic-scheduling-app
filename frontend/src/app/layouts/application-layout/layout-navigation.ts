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

// Workspace routes are development previews until authentication and guards are ready.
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
    brandPath: '/dev/customer',
    label: 'Navegação do cliente',
    items: [
      { label: 'Meus agendamentos', path: '/dev/customer' },
      { label: 'Agendar horário', path: '/dev/customer/booking' },
    ],
  },
  admin: {
    brandPath: '/dev/admin',
    label: 'Navegação administrativa',
    items: [
      { label: 'Agenda', path: '/dev/admin' },
      { label: 'Serviços', path: '/dev/admin/services' },
      { label: 'Expediente', path: '/dev/admin/business-hours' },
      { label: 'Períodos bloqueados', path: '/dev/admin/blocked-periods' },
    ],
  },
};

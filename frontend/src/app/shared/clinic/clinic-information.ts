/** Public clinic information shared by the landing page and patient appointments. */
export const CLINIC_INFORMATION = {
  name: 'Rosangela Noda · Podologia',
  email: 'tnrosangela@gmail.com',
  phoneLabel: '(43) 9 8432-4391',
  phoneHref: 'tel:+5543984324391',
  whatsappHref: 'https://wa.me/5543984324391',
  street: 'Rua Espírito Santo, 653',
  office: 'Edifício Mercúrio · Sala 604',
  city: 'Londrina – PR',
  mapHref: 'https://www.google.com/maps/search/?api=1&query=Rua%20Esp%C3%ADrito%20Santo%2C%20653%2C%20Londrina%20PR',
  // Set to 'brand/clinic-professional.jpg' after adding the authorized portrait to public/brand/.
  professionalPhoto: '' as string,
} as const;

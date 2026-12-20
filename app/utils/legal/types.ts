/** A legal page: titled sections of paragraphs and bullet lists. `{email}` becomes the contact link. */
export type LegalBlock = string | { list: string[] }
export interface LegalSection { id: string; title: string; body: LegalBlock[] }
export interface LegalDoc { title: string; intro: string; sections: LegalSection[] }
export type LegalLocale = 'id' | 'en'

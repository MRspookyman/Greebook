import { remembered } from './remembered'

/** How the shelf is looked at: spines, as they stand, or covers facing out. */
export type ShelfView = 'lomos' | 'portadas'

export const [useShelfView, setShelfView] = remembered<ShelfView>('gb.estanteria.vista', ['lomos', 'portadas'])

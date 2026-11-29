const key = (slug: string) => `sale-juntada:decline:${slug}`;

/** Recuerda, mientras ingresa, que la persona quería avisar que no puede ir. */
export const declineIntent = {
  remember(slug: string, wants: boolean) {
    try {
      if (wants) window.sessionStorage.setItem(key(slug), "1");
      else window.sessionStorage.removeItem(key(slug));
    } catch {
      // Sin almacenamiento sólo se pierde el atajo: el botón sigue disponible.
    }
  },
  read(slug: string) {
    try {
      return window.sessionStorage.getItem(key(slug)) === "1";
    } catch {
      return false;
    }
  },
};

/**
 * Compte ouvert dans cette fenêtre. Il est propre à la fenêtre (sessionStorage) ; une nouvelle fenêtre reprend le
 * dernier compte utilisé. 0 signifie « aucun compte », par exemple après une déconnexion.
 */
const ACCOUNT = 'wakacm.account';
let accountId = 0;
try {
  accountId = Number(sessionStorage.getItem(ACCOUNT) ?? localStorage.getItem(ACCOUNT)) || 0;
  sessionStorage.setItem(ACCOUNT, `${accountId}`);
} catch {
  // Stockage inaccessible : le compte reste connu tant que la page est ouverte.
}

export const account = {
  get id(): number {
    return accountId;
  },
  use(id: number): void {
    accountId = id;
    try {
      sessionStorage.setItem(ACCOUNT, `${id}`);
      if (id) localStorage.setItem(ACCOUNT, `${id}`);
    } catch {
      // Voir plus haut.
    }
  },
  /** Nom de stockage réservé au compte : les données d'un compte ne sont jamais lues par un autre. */
  key: (name: string): string => `${name}.${accountId}`,
};

/** Accès tolérant au stockage local : navigation privée et quotas pleins ne doivent rien casser. */
export const storage = {
  get<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem('wakacm.' + key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown): boolean {
    try {
      localStorage.setItem('wakacm.' + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem('wakacm.' + key);
    } catch {
      // Rien à supprimer si le stockage est inaccessible.
    }
  },
};

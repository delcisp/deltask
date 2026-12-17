declare global {
  namespace Express {
    interface Request {
      /** Preenchido pelo middleware de autenticação. */
      auth?: { userId: string };
      requestId?: string;
    }
  }
}

export {};

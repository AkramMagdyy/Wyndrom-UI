export interface OkResult<T> {
  ok: true;
  value: T;
}

export interface ErrResult<E> {
  ok: false;
  error: E;
}

export type Result<T, E> = OkResult<T> | ErrResult<E>;

export const ok = <T>(value: T): OkResult<T> => ({ ok: true, value });

export const err = <E>(error: E): ErrResult<E> => ({ ok: false, error });

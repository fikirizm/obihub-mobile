// Dönüş bağlantısından gelen şifreli yanıtı satış ekranına taşır (yalnız bellekte).
let data = "";
let listener: (() => void) | null = null;

export function setNeoposReturn(value: string) {
  data = value;
  listener?.();
}

export function takeNeoposReturn(): string {
  const v = data;
  data = "";
  return v;
}

export function onNeoposReturn(fn: () => void) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}

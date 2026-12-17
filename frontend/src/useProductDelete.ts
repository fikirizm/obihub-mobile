// T-0239: silme akışının (src/product-delete.ts) uygulama bağlantısı: onay penceresi, istekler, önbellek ve sonuç iletisi.
import { useRef, useState } from "react";
import { request } from "./api";
import { forgetProducts, markCatalogDirty } from "./catalogCache";
import { deleteProducts, lockedIds, type DeleteResult } from "./product-delete";
import { useFeedback } from "./ui/Feedback";

export function useProductDelete(token: string | null | undefined) {
  const { confirm, toast } = useFeedback();
  const [deleting, setDeleting] = useState(false);
  // Kilit ref'te: aynı çizimde gelen ikinci dokunuş state'in eski değerini görür.
  const busy = useRef(false);
  // locked verilmezse seçimdeki Paraşüt kalemleri önce okunur (mayBeLocked: firma Paraşüt kullanıyor ya da ayar henüz okunmadı).
  const remove = async (ids: string[], options: { locked?: string[]; name?: string; mayBeLocked?: boolean; archived?: boolean } = {}): Promise<DeleteResult | null> => {
    if (!token || busy.current) return null;
    busy.current = true;
    setDeleting(true);
    try {
      const get = (path: string) => request<unknown>(path, { method: "GET" }, token);
      const locked = options.locked ?? (options.mayBeLocked ? await lockedIds(get, ids) : []);
      const result = await deleteProducts(
        {
          confirm,
          post: (path, body) => request<any>(path, { method: "POST", body: JSON.stringify(body) }, token),
          del: (path) => request<any>(path, { method: "DELETE" }, token),
        },
        { ids, locked, name: options.name, archived: options.archived }
      );
      if (result.changed) {
        forgetProducts(ids.filter((id) => !result.remaining.includes(id)));
        markCatalogDirty();
      }
      if (result.message) toast(result.message, result.kind);
      return result;
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  };
  return { remove, deleting };
}

// Dalga B3 / T-0227 — ürün detayında medya (görsel + kısa video) ve satış durumu.
// Görsel: kamera / galeri, POST /products/{id}/images. Video: yalnız galeri, iOS'ta H.264 MP4'e dışa aktarılır
// (kamera yolu .mov verir, sunucu reddeder), POST/DELETE /products/{id}/videos. Sıra: PATCH (görsel/ana görsel) +
// PUT /products/{id}/media/order (videonun yeri); web ile aynı. Kurallar: ../product-media.
// Satış durumu: POST /products/{id}/bulk-sales-status {open|close} — eşleşik tüm kanallarda.
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image as ExpoImage } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useVideoPlayer, VideoView } from "expo-video";
import { makeMain, mediaItems, moveItem, orderFor, reorderPlan, videoMime, videoProblem, type MediaItem } from "../product-media";
import { mainFromResponse, mediaError } from "../media-errors";
import { deleteProductImage, deleteProductVideo, getProductLinks, orderProductMedia, patchProductImages, setProductSalesStatus, uploadProductImages, uploadProductVideo, type ProductLinks, type UploadFile } from "../api-urun-stok";
import { haptic } from "../haptics";
import { useTheme } from "../theme/ThemeProvider";
import { radius, spacing, type, palette } from "../theme/tokens";
import { useFeedback } from "../ui/Feedback";
import { Button, ButtonGroup } from "../ui/Button";
import { LineGroup, SectionTitle } from "../ui/ListRow";
import { ActionSheet } from "../ui/Sheet";
import { AlertIcon, PlusIcon } from "./Icons";
import { PressableScale } from "./KPICard";

const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;
// Bu oturumda yüklenen görsellerin adres → kimlik eşlemesi (silmede R2'den de kaldırmak için).
const uploadedIds = new Map<string, string>();

const mimeOf = (a: ImagePicker.ImagePickerAsset) => {
  const t = String(a.mimeType || "").toLowerCase();
  if (t === "image/png" || t === "image/webp" || t === "image/jpeg") return t;
  const n = String(a.fileName || a.uri).toLowerCase();
  return n.endsWith(".png") ? "image/png" : n.endsWith(".webp") ? "image/webp" : "image/jpeg";
};

// Faz A M5: hata metinleri ve yanıttaki ana görsel ../media-errors (saf, birim testli).

// Sessiz döngü klip; altta poster kalır (yüklenene dek).
function LoopVideo({ src, poster, fit }: { src: string; poster: string; fit: "cover" | "contain" }) {
  const player = useVideoPlayer(src, (p) => {
    p.loop = true;
    p.muted = true;
  });
  // Görünüm bağlandıktan sonra: web'de kurulum anındaki play() boşa gider.
  useEffect(() => {
    player.play();
  }, [player]);
  return (
    <View style={styles.img} pointerEvents="none">
      {poster ? <ExpoImage source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit={fit} /> : null}
      <VideoView player={player} style={styles.img} contentFit={fit} nativeControls={false} surfaceType="textureView" />
    </View>
  );
}

export function ProductMedia({
  token,
  productId,
  links,
  canEdit,
  onChanged,
}: {
  token: string;
  productId: string;
  links: ProductLinks | null;
  canEdit: boolean;
  onChanged: (imageUrl: string | null) => void;
}) {
  const { colors, studio } = useTheme();
  const { toast, confirm, choose } = useFeedback();
  const [busy, setBusy] = useState<string | null>(null);
  const images = links?.images || [];
  const main = links?.imageUrl || images[0] || "";
  const videos = links?.videos || [];
  const items = mediaItems(images, main, videos);
  const [selected, setSelected] = useState<string | null>(null);
  const selIndex = items.findIndex((m) => m.src === selected);
  const sel: MediaItem | undefined = items[selIndex];

  const pick = async () => {
    if (busy) return;
    const source =
      Platform.OS === "web"
        ? "library"
        : await choose<"camera" | "library" | "video">({
            title: "Medya ekle",
            options: [
              { value: "camera", label: "Fotoğraf çek" },
              { value: "library", label: "Fotoğraflardan seç" },
              { value: "video", label: "Video seç" },
            ],
          });
    if (!source) return;
    try {
      const perm = source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        toast(source === "camera" ? "Kamera izni verilmedi. Ayarlar'dan izin verebilirsiniz." : "Fotoğraflara erişim izni verilmedi. Ayarlar'dan izin verebilirsiniz.", "error");
        return;
      }
      if (source === "video") return await addVideo();
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: source === "library", selectionLimit: MAX_FILES };
      const res = source === "camera" ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled || !res.assets?.length) return;
      const assets = res.assets.slice(0, MAX_FILES);
      if (assets.some((a) => (a.fileSize || 0) > MAX_BYTES)) {
        toast("Görsel 10 MB'tan büyük; daha küçük bir görsel seçin.", "error");
        return;
      }
      const files: UploadFile[] = assets.map((a, i) => {
        const type = mimeOf(a);
        return { uri: a.uri, type, name: a.fileName || `urun-${Date.now()}-${i}.${type.split("/")[1].replace("jpeg", "jpg")}` };
      });
      setBusy("upload");
      const out = await uploadProductImages(token, productId, files);
      out.images.forEach((im: { id: string; url: string }) => im.id && im.url && uploadedIds.set(im.url, im.id));
      toast(out.images.length > 1 ? `${out.images.length} görsel eklendi.` : "Görsel eklendi.", "success");
      onChanged(out.imageUrl || null);
    } catch (e: any) {
      const err = mediaError(e);
      toast(err.text, "error");
      if (err.reload) onChanged(main || null);
    } finally {
      setBusy(null);
    }
  };

  // Galeriden video (web'de dosya seçici). Sunucunun hata metni olduğu gibi gösterilir.
  const addVideo = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], videoExportPreset: ImagePicker.VideoExportPreset.H264_960x540 });
      const a = res.canceled ? undefined : res.assets?.[0];
      if (!a) return;
      const problem = videoProblem(a, videos.length);
      if (problem) {
        toast(problem, "error");
        return;
      }
      const type = videoMime(a);
      setBusy("upload");
      await uploadProductVideo(token, productId, { uri: a.uri, type, name: `urun-${Date.now()}.${type === "video/webm" ? "webm" : "mp4"}` });
      toast("Video eklendi.", "success");
      onChanged(main || null);
    } catch (e: any) {
      toast(e?.message || "Video yüklenemedi.", "error");
    }
  };

  // Sıralama / ana görsel: önce görsel sırası (PATCH), sonra videonun yeri (PUT).
  const rearrange = async (after: MediaItem[]) => {
    if (busy || !sel) return;
    const { patch, order } = reorderPlan(items, after);
    setSelected(null);
    setBusy(sel.src);
    try {
      let nextMain = main || null;
      let serverImages = items.filter((m) => m.type === "image").map((m) => m.src);
      if (patch) {
        // Dış adres ana görsel yapılınca sunucu onu R2'ye (WebP) alır: yanıttaki adres esas.
        const r = await patchProductImages(token, productId, patch.images, patch.image_url || null);
        nextMain = mainFromResponse(r, patch.image_url || null);
        if (order) serverImages = (await getProductLinks(token, productId)).mediaImages;
      }
      if (order) await orderProductMedia(token, productId, orderFor(after, serverImages));
      haptic.success();
      onChanged(nextMain);
    } catch (e: any) {
      toast(sel.type === "video" || order ? e?.message || "Sıra kaydedilemedi." : mediaError(e).text, "error");
      onChanged(main || null);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (busy || !sel) return;
    const target = sel;
    setSelected(null);
    const video = target.type === "video";
    const ok = await confirm({
      title: video ? "Video kaldırılsın mı?" : "Görsel kaldırılsın mı?",
      message: video ? "Video üründen silinir." : "Görsel üründen kaldırılır.",
      confirmLabel: "Kaldır",
      destructive: true,
    });
    if (!ok) return;
    const url = target.src;
    setBusy(url);
    try {
      if (target.type === "video") {
        await deleteProductVideo(token, productId, target.videoId);
        onChanged(main || null);
      } else {
        // Yüklenmiş görselin kimliği sunucudan (uploaded_images) ya da bu oturumdaki yüklemeden; yoksa PATCH (sunucu R2'den de siler).
        const id = uploadedIds.get(url) || links?.uploadedImages.find((u) => u.url === url)?.id;
        if (id) {
          const r = await deleteProductImage(token, productId, id);
          uploadedIds.delete(url);
          onChanged(r?.image_url ?? null);
        } else {
          const rest = images.filter((u) => u !== url);
          const nextMain = url === main ? rest[0] || null : main || null;
          const r = await patchProductImages(token, productId, rest, nextMain);
          onChanged(mainFromResponse(r, nextMain));
        }
      }
      toast(video ? "Video kaldırıldı." : "Görsel kaldırıldı.", "success");
    } catch (e: any) {
      const err = video ? { text: e?.message || "Video silinemedi.", reload: false } : mediaError(e);
      toast(err.text, "error");
      if (err.reload) onChanged(main || null);
    } finally {
      setBusy(null);
    }
  };

  return (
    <View testID="product-media">
      <SectionTitle
        title="Görseller ve video"
        action={
          <Text style={[type.caption, { color: colors.textTertiary }]}>
            {[images.length ? `${images.length} görsel` : "", videos.length ? `${videos.length} video` : ""].filter(Boolean).join(" · ")}
          </Text>
        }
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {items.map((m, i) => (
          <PressableScale
            key={m.src}
            testID={`media-${i}`}
            onPress={() => setSelected(m.src)}
            disabled={!canEdit && m.type === "image"}
            accessibilityRole="button"
            accessibilityLabel={m.type === "video" ? "Video" : m.main ? "Ana görsel" : "Görsel"}
            style={[styles.thumb, { borderColor: m.type === "image" && m.main ? colors.primary : colors.borderSubtle, backgroundColor: studio.merch }]}
          >
            {m.type === "video" ? <LoopVideo src={m.src} poster={m.poster} fit="cover" /> : <ExpoImage source={{ uri: m.src }} style={styles.img} contentFit="cover" transition={150} />}
            {m.type === "video" || m.main ? (
              <View style={[styles.mainTag, { backgroundColor: m.type === "video" ? palette.light.overlay : colors.primary }]}>
                <Text style={styles.mainText}>{m.type === "video" ? "Video" : "Ana"}</Text>
              </View>
            ) : null}
            {busy === m.src ? (
              <View style={styles.busy}>
                <ActivityIndicator color={palette.light.onSolid} />
              </View>
            ) : null}
          </PressableScale>
        ))}
        {canEdit ? (
          <PressableScale
            testID="media-add"
            onPress={pick}
            accessibilityRole="button"
            accessibilityLabel="Fotoğraf ya da video ekle"
            style={[styles.thumb, styles.add, { borderColor: colors.border }]}
          >
            {busy === "upload" ? <ActivityIndicator color={colors.primary} /> : <PlusIcon size={22} color={colors.primary} />}
            <Text style={[type.caption, { color: colors.primary, fontWeight: "600" }]}>{busy === "upload" ? "Yükleniyor" : "Ekle"}</Text>
          </PressableScale>
        ) : null}
        {!items.length && !canEdit ? <Text style={[type.footnote, { color: colors.textTertiary }]}>Bu üründe görsel yok.</Text> : null}
      </ScrollView>
      <ActionSheet
        testID="media-sheet"
        visible={Boolean(sel)}
        title={sel?.type === "video" ? "Video" : "Görsel"}
        sub={sel ? `${selIndex + 1} / ${items.length}. sırada` : undefined}
        onClose={() => setSelected(null)}
        actions={
          canEdit && sel
            ? [
                ...(sel.type === "image" && !sel.main ? [{ key: "main", testID: "media-main", label: "Ana görsel yap", onPress: () => rearrange(makeMain(items, selIndex)) }] : []),
                ...(selIndex > 0 ? [{ key: "left", testID: "media-left", label: "Öne al", onPress: () => rearrange(moveItem(items, selIndex, selIndex - 1)) }] : []),
                ...(selIndex < items.length - 1 ? [{ key: "right", testID: "media-right", label: "Geriye al", onPress: () => rearrange(moveItem(items, selIndex, selIndex + 1)) }] : []),
              ]
            : []
        }
        risky={canEdit && sel ? [{ key: "remove", testID: "media-remove", label: "Kaldır", onPress: remove }] : []}
      >
        {sel ? (
          <View style={[styles.preview, { backgroundColor: studio.merch }]}>
            {sel.type === "video" ? <LoopVideo key={sel.src} src={sel.src} poster={sel.poster} fit="contain" /> : <ExpoImage source={{ uri: sel.src }} style={styles.img} contentFit="contain" />}
          </View>
        ) : null}
      </ActionSheet>
    </View>
  );
}

// Eşleşik kanallarda satış durumu. Sunucu kanal başına active/inactive tutar; karışık durumda ikisi de sunulur.
export function ProductSalesStatus({
  token,
  productId,
  links,
  canEdit,
  onChanged,
}: {
  token: string;
  productId: string;
  links: ProductLinks | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const { colors } = useTheme();
  const { toast, confirm } = useFeedback();
  const [busy, setBusy] = useState<"open" | "close" | null>(null);
  const linked = Object.keys(links?.channelLinks || {}).length + (links?.parasutProductId ? 1 : 0);
  if (!links || linked === 0) return null;
  const values = Object.values(links.salesStatus || {});
  const closed = values.filter((v) => v === "inactive").length;
  const state = closed === 0 ? "open" : closed >= values.length && values.length > 0 ? "closed" : "mixed";

  const run = async (action: "open" | "close") => {
    if (busy) return;
    const ok = await confirm({
      title: action === "open" ? "Tüm kanallarda satışa açılsın mı?" : "Tüm kanallarda satışa kapatılsın mı?",
      message: `Ürünün eşleşik olduğu ${linked} kanalda satış durumu ${action === "open" ? "açık" : "kapalı"} yapılır.`,
      confirmLabel: action === "open" ? "Satışa aç" : "Satışa kapat",
      destructive: action === "close",
    });
    if (!ok) return;
    setBusy(action);
    try {
      const r = await setProductSalesStatus(token, productId, action);
      toast(`${r?.affected_count ?? linked} kanalda ${action === "open" ? "satışa açıldı" : "satışa kapatıldı"}.`, "success");
      onChanged();
    } catch (e: any) {
      toast(e?.message || "Satış durumu değiştirilemedi.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View testID="product-sales-status">
      <SectionTitle title="Satış durumu" />
      <LineGroup style={styles.salesCard}>
        <View style={styles.salesHead}>
          <View style={[styles.dot, { backgroundColor: state === "open" ? colors.success : state === "closed" ? colors.error : colors.amber }]} />
          <Text style={[type.bodyStrong, { color: colors.textPrimary, flex: 1 }]}>
            {state === "open" ? "Satışta" : state === "closed" ? "Satışa kapalı" : "Bazı kanallarda kapalı"}
          </Text>
          <Text style={[type.caption, { color: colors.textTertiary }]}>{`${linked} kanal`}</Text>
        </View>
        {state === "mixed" ? (
          <View style={styles.salesNote}>
            <AlertIcon size={14} color={colors.amber} />
            <Text style={[type.caption, { color: colors.textSecondary, flex: 1 }]}>{`${closed} kanalda satışa kapalı.`}</Text>
          </View>
        ) : null}
        {canEdit ? (
          <ButtonGroup style={styles.salesActions}>
            {state !== "open" ? <Button testID="sales-open" size="sm" label="Satışa aç" busy={busy === "open"} onPress={() => run("open")} /> : null}
            {state !== "closed" ? (
              <Button testID="sales-close" size="sm" variant="secondary" label="Satışa kapat" busy={busy === "close"} onPress={() => run("close")} />
            ) : null}
          </ButtonGroup>
        ) : null}
      </LineGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: spacing.lg, gap: spacing.sm, alignItems: "center", minHeight: 96 },
  thumb: { width: 88, height: 88, borderRadius: radius.md, borderWidth: 2, overflow: "hidden" },
  img: { width: "100%", height: "100%" },
  preview: { height: 260, borderRadius: radius.md, overflow: "hidden" },
  add: { borderStyle: "dashed", borderWidth: 1.5, alignItems: "center", justifyContent: "center", gap: 2 },
  mainTag: { position: "absolute", left: 4, top: 4, paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill },
  mainText: { color: palette.light.onSolid, fontSize: 11, fontWeight: "700" },
  busy: { ...StyleSheet.absoluteFillObject, backgroundColor: palette.light.overlay, alignItems: "center", justifyContent: "center" },
  salesCard: { marginHorizontal: spacing.lg, padding: spacing.md, gap: spacing.sm },
  salesHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  salesNote: { flexDirection: "row", gap: spacing.xs, alignItems: "center" },
  salesActions: { flexDirection: "row", gap: spacing.sm },
});

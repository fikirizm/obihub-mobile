// Kanal ayarları: kanal ekranının (siparişler) sağ üstündeki Ayarlar simgesinden açılır (T-0093).
// Ürün aktarımı, sipariş faturası (tahsilat kasası, otomatik resmileştirme), kargo etiketi ve Amazon stok gönderimi.
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/auth/AuthProvider";
import { channelPerms } from "../src/auth/channel-perms";
import { getIntegrations } from "../src/api";
import { channelCards } from "../src/channel-import";
import { InvoiceSettingsCard } from "../src/components/integrations/InvoiceSettingsCard";
import { LabelTemplateCard } from "../src/components/integrations/LabelTemplateCard";
import { AmazonStockPushCard } from "../src/components/integrations/AmazonStockPushCard";
import { EmptyState } from "../src/components/EmptyState";
import { DownloadIcon, InboxIcon, SettingsIcon } from "../src/components/Icons";
import { Skeleton } from "../src/components/Skeleton";
import { StackHeader } from "../src/ui/Header";
import { LineGroup, IconTile, ListRow, SectionTitle } from "../src/ui/ListRow";
import { useTheme } from "../src/theme/ThemeProvider";
import { spacing } from "../src/theme/tokens";
import { providerLabel } from "../src/utils";
import type { Integration } from "../src/types";

export default function ChannelSettings() {
  const integrationId = String(useLocalSearchParams<{ id: string }>().id || "");
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const [integration, setIntegration] = useState<Integration | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const list = await getIntegrations(token);
      setIntegration((list || []).find((i) => i.id === integrationId) || null);
    } catch {
      // Okunamazsa boş durum gösterilir.
    } finally {
      setLoading(false);
    }
  }, [token, integrationId]);
  useEffect(() => {
    load();
  }, [load]);

  const provider = String((integration as any)?.provider || "").toLowerCase();
  const cards = channelCards(provider, channelPerms(user));
  // Her izinle bile kart yoksa kanalın ayarı yoktur; aksi halde eksik olan izindir.
  const hasSettings = channelCards(provider, { manageCatalog: true, integrations: true, inventory: true, settings: true }).any;

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="channel-settings">
      <StackHeader title="Kanal ayarları" subtitle={integration?.name || providerLabel(provider) || undefined} />
      <ScrollView contentContainerStyle={styles.body}>
        {loading ? (
          <View style={styles.block}>
            <Skeleton width="100%" height={120} borderRadius={16} />
          </View>
        ) : !integration || !cards.any ? (
          <EmptyState
            icon={<SettingsIcon size={30} color={colors.textTertiary} />}
            title={!integration ? "Kanal okunamadı" : hasSettings ? "Ayar görme izniniz yok" : "Bu kanal için ayar yok"}
            description={!integration ? "Mağaza listesine dönüp yeniden açın." : hasSettings ? "Kanal ayarları için entegrasyon görme izni gerekir." : "Siparişleri mağaza ekranından izleyebilirsiniz."}
          />
        ) : (
          <>
            {cards.import ? (
              <>
                <SectionTitle title="Ürünler" />
                <LineGroup style={styles.block}>
                  <ListRow
                    testID="integration-channel-import"
                    leading={
                      <IconTile>
                        <DownloadIcon size={18} color={colors.primary} />
                      </IconTile>
                    }
                    title="Ürünleri çek"
                    subtitle="Kanaldaki ürünleri önizle, eşleştir, aktar"
                    chevron
                    onPress={() => router.push({ pathname: "/channel-import", params: { integrationId } } as any)}
                  />
                  <ListRow
                    testID="integration-channel-queue"
                    leading={
                      <IconTile>
                        <InboxIcon size={18} color={colors.primary} />
                      </IconTile>
                    }
                    title="Onay bekleyenler"
                    subtitle="Emin olunamayan eşleşmeler"
                    chevron
                    divider
                    onPress={() => router.push({ pathname: "/channel-import/queue", params: { integrationId } } as any)}
                  />
                </LineGroup>
              </>
            ) : null}
            <InvoiceSettingsCard integration={integration} onSaved={load} />
            {cards.label ? <LabelTemplateCard integration={integration} onSaved={load} /> : null}
            <AmazonStockPushCard integration={integration} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  body: { paddingBottom: spacing.huge, paddingTop: spacing.xs },
  block: { marginHorizontal: spacing.lg },
});

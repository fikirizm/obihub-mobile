// Kanal ayarları: kanal ekranının (siparişler) sağ üstündeki Ayarlar simgesinden açılır (T-0093).
// Ürün aktarımı, sipariş faturası (tahsilat kasası, otomatik resmileştirme) ve Amazon stok gönderimi.
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useAuth } from "../src/auth/AuthProvider";
import { canAccess, canManage } from "../src/auth/permissions";
import { getIntegrations } from "../src/api";
import { PROVIDERS as IMPORT_PROVIDERS } from "../src/channel-import";
import { InvoiceSettingsCard } from "../src/components/integrations/InvoiceSettingsCard";
import { AmazonStockPushCard } from "../src/components/integrations/AmazonStockPushCard";
import { EmptyState } from "../src/components/EmptyState";
import { DownloadIcon, InboxIcon, SettingsIcon } from "../src/components/Icons";
import { Skeleton } from "../src/components/Skeleton";
import { StackHeader } from "../src/ui/Header";
import { Card, IconTile, ListRow, SectionTitle } from "../src/ui/ListRow";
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
  const canImport = canManage(user, "catalog") && IMPORT_PROVIDERS.includes(provider);
  const canSee = canImport || canAccess(user, "integrations");

  return (
    <View style={[styles.wrap, { backgroundColor: colors.background }]} testID="channel-settings">
      <StackHeader title="Kanal ayarları" subtitle={integration?.name || providerLabel(provider) || undefined} />
      <ScrollView contentContainerStyle={styles.body}>
        {loading ? (
          <View style={styles.block}>
            <Skeleton width="100%" height={120} borderRadius={16} />
          </View>
        ) : !integration || !canSee ? (
          <EmptyState
            icon={<SettingsIcon size={30} color={colors.textTertiary} />}
            title={integration ? "Ayar görme izniniz yok" : "Kanal okunamadı"}
            description={integration ? "Kanal ayarları için entegrasyon görme izni gerekir." : "Mağaza listesine dönüp yeniden açın."}
          />
        ) : (
          <>
            {canImport ? (
              <>
                <SectionTitle title="Ürünler" />
                <Card style={styles.block}>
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
                </Card>
              </>
            ) : null}
            <InvoiceSettingsCard integration={integration} onSaved={load} />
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

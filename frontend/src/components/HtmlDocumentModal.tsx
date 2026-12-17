// T-0229 / T-0111: PDF'i olmayan gelen e-faturanın UBL'den üretilmiş HTML görünümü; betik çalışmaz, bağlantı açılmaz.
import React from "react";
import { Modal, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { allowDocumentRequest, safeDocumentHtml } from "../html-document";
import { spacing } from "../theme/tokens";
import { useTheme } from "../theme/ThemeProvider";
import { Button } from "../ui/Button";

export function HtmlDocumentModal({ html, onClose }: { html: string | null; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={html !== null} animationType="slide" onRequestClose={onClose}>
      <View testID="html-document" style={[styles.wrap, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.bar}>
          <Button testID="html-document-close" size="sm" variant="secondary" label="Kapat" onPress={onClose} />
        </View>
        {html === null ? null : Platform.OS === "web" ? (
          React.createElement("iframe", { title: "Fatura belgesi", sandbox: "", srcDoc: safeDocumentHtml(html), style: { flex: 1, border: 0 } })
        ) : (
          // originWhitelist her adresi içeri alır: listede olmayan adresi kütüphane denetime sormadan dış tarayıcıda açar.
          // Kararı yalnız onShouldStartLoadWithRequest verir ve belge dışındaki her gezinmeyi sessizce engeller.
          <WebView
            source={{ html: safeDocumentHtml(html) }}
            javaScriptEnabled={false}
            originWhitelist={["*"]}
            onShouldStartLoadWithRequest={(r) => allowDocumentRequest(r.url)}
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
            style={styles.wrap}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  bar: { alignItems: "flex-end", padding: spacing.sm },
});

// Card da passagem bíblica (0.7.8): sobe quando a pessoa toca numa referência sublinhada em qualquer texto do
// leitor ("Lc 24,13-35", "Sl 22(23)"...; src/biblia/referencias.ts). Abre em 60% da tela; puxar para cima expande
// para a tela toda e "Capítulo inteiro" continua a leitura; tocar fora fecha.
// Por enquanto mostra a Bíblia Ave-Maria pelo Bible.com (a página do próprio site, com internet). Quando a Editora
// Ave-Maria autorizar, o mesmo card passa a mostrar o texto guardado no app, com os mesmos gestos.

import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { type SFSymbol } from 'expo-symbols';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { enderecoBibleCom } from '@/biblia/referencias';
import { Espaco, fonteTitulo, usePaleta } from '@/tema';
import { Botao, BotaoCabecalho, Fundo, Icone, toque } from '@/ui/base';

const CODIGO = /^[1-3]?[A-Z]{2,3}\.\d{1,3}(?:\.\d{1,3}(?:-\d{1,3})?)?$/;
const DO_SITE = /^https:\/\/(?:www\.)?bible\.com\//;

export default function TelaPassagem() {
  const c = usePaleta();
  const p = useLocalSearchParams<{ ref?: string; titulo?: string }>();
  const codigo = typeof p.ref === 'string' && CODIGO.test(p.ref) ? p.ref : null;
  const titulo = (typeof p.titulo === 'string' && p.titulo) || 'Passagem';
  const temVersos = !!codigo && codigo.split('.').length > 2;
  const [capitulo, setCapitulo] = useState(!temVersos);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const endereco = codigo ? enderecoBibleCom(codigo, capitulo) : null;

  const escolher = (cap: boolean) => {
    if (cap === capitulo) return;
    toque();
    setCapitulo(cap);
    setCarregando(true);
    setFalhou(false);
  };

  // dentro do card, só o Bible.com; outro site abre no navegador; links de app (youversion://, intent://) não abrem
  const podeAbrir = (r: WebViewNavigation & { isTopFrame?: boolean }) => {
    if (r.isTopFrame === false) return true;
    if (DO_SITE.test(r.url) || r.url.startsWith('about:')) return true;
    if (/^https?:\/\//.test(r.url)) WebBrowser.openBrowserAsync(r.url).catch(() => {});
    return false;
  };

  return (
    <Fundo>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Espaco.m, paddingTop: Espaco.xl, paddingHorizontal: Espaco.l, paddingBottom: Espaco.s }}>
        <Icone nome="text.book.closed" tamanho={22} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.texto, ...fonteTitulo(20) }} numberOfLines={1}>
            {titulo}
          </Text>
          <Text style={{ color: c.textoFraco, fontSize: 13 }} numberOfLines={1}>
            Bíblia Ave-Maria · Bible.com
          </Text>
        </View>
        {endereco ? <BotaoCabecalho icone="safari" rotulo="Abrir no navegador" onPress={() => WebBrowser.openBrowserAsync(endereco)} /> : null}
      </View>

      {temVersos ? (
        <View style={{ flexDirection: 'row', gap: Espaco.s, paddingHorizontal: Espaco.l, paddingBottom: Espaco.s }}>
          <Opcao c={c} ativa={!capitulo} rotulo="Passagem" onPress={() => escolher(false)} />
          <Opcao c={c} ativa={capitulo} rotulo="Capítulo inteiro" onPress={() => escolher(true)} />
        </View>
      ) : null}

      <View style={{ flex: 1, backgroundColor: c.leitorFundo }}>
        {!endereco ? (
          <Falha c={c} icone="info.circle" texto="Não foi possível entender esta referência." />
        ) : falhou ? (
          <Falha
            c={c}
            icone="wifi.slash"
            texto="Sem conexão. Por enquanto a passagem vem do Bible.com e precisa de internet."
            tentar={() => {
              setFalhou(false);
              setCarregando(true);
              setTentativa((t) => t + 1);
            }}
          />
        ) : (
          <WebView
            key={`${endereco}#${tentativa}`}
            source={{ uri: endereco }}
            style={{ flex: 1, backgroundColor: c.leitorFundo }}
            originWhitelist={['https://*', 'about:*']}
            onShouldStartLoadWithRequest={podeAbrir}
            onLoadEnd={() => setCarregando(false)}
            onError={() => {
              setCarregando(false);
              setFalhou(true);
            }}
            onHttpError={(e) => {
              if (e.nativeEvent.statusCode >= 500) setFalhou(true);
            }}
            nestedScrollEnabled
            allowsBackForwardNavigationGestures
            setSupportMultipleWindows={false}
            allowsLinkPreview={false}
          />
        )}
        {carregando && endereco && !falhou ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 40, left: 0, right: 0, alignItems: 'center' }}>
            <ActivityIndicator color={c.destaque} />
          </View>
        ) : null}
      </View>
    </Fundo>
  );
}

type Cores = ReturnType<typeof usePaleta>;

function Opcao({ c, ativa, rotulo, onPress }: { c: Cores; ativa: boolean; rotulo: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: ativa }}
      style={({ pressed }) => ({
        opacity: pressed ? 0.6 : 1,
        paddingVertical: 7,
        paddingHorizontal: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: ativa ? c.destaque : c.borda,
        backgroundColor: ativa ? c.destaque : 'transparent',
      })}>
      <Text style={{ color: ativa ? c.leitorFundo : c.texto, fontSize: 14, fontWeight: '600' }}>{rotulo}</Text>
    </Pressable>
  );
}

function Falha({ c, icone, texto, tentar }: { c: Cores; icone: SFSymbol; texto: string; tentar?: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: 48, paddingHorizontal: Espaco.xl, gap: Espaco.m }}>
      <Icone nome={icone} cor={c.textoFraco} tamanho={28} />
      <Text style={{ color: c.textoFraco, fontSize: 15, textAlign: 'center' }}>{texto}</Text>
      {tentar ? <Botao titulo="Tentar de novo" tipo="secundario" onPress={tentar} /> : null}
    </View>
  );
}

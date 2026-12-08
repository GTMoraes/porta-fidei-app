// Ajustar a imagem do dia ou da vida do santo (0.7.13). Só administrador, com "Ligar os ajustes de imagem" no balão
// dos testes (estado/ajusteImagens.ts). Abre pelo "Ajustar imagem" do cartão do dia (tipo 'dia') ou da vida do santo
// (tipo 'santo'). Vale para a celebração em todos os anos e para todo mundo (servidor: imagens.js).
//  - Arrastar a imagem para cima e para baixo escolhe o recorte (o quadro tem o tamanho de onde ela aparece).
//  - "Trocar por uma foto": escolhe uma imagem do aparelho, que fica no lugar da do pacote.
//  - "Voltar à imagem original": apaga o recorte e a imagem trocada.

import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { imagemDoSanto, imagemUri, usePacote } from '@/conteudo/pacote';
import { ajusteDe, FOCO_PADRAO } from '@/estado/ajusteImagens';
import { atualizar, salvarFocoImagem, trocarImagem, useServidor, voltarImagemOriginal, type TipoImagem } from '@/servidor/api';
import { Espaco, usePaleta } from '@/tema';
import { Aviso, Botao, Fundo, Secao, toque } from '@/ui/base';

export default function AjustarImagem() {
  const p = useLocalSearchParams<{ tipo?: string; slug?: string; nome?: string }>();
  const tipo: TipoImagem = p.tipo === 'santo' ? 'santo' : 'dia';
  const slug = typeof p.slug === 'string' ? p.slug : '';
  const nav = useNavigation();
  const c = usePaleta();
  const { width: W, height: H } = useWindowDimensions();
  usePacote();
  const srv = useServidor();
  const ajuste = ajusteDe(srv.comunidade, tipo, slug);
  const original = tipo === 'dia' ? imagemUri(`paints/${slug}`) : (() => {
    const r = imagemDoSanto(`santos/${slug}`);
    return r ? imagemUri(r) : undefined;
  })();
  const uri = ajuste.uri ?? original;

  const [foco, setFoco] = useState(ajuste.foco);
  const [tam, setTam] = useState<{ w: number; h: number } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const focoInicio = useRef(foco);

  useEffect(() => {
    nav.setOptions({ title: tipo === 'dia' ? 'Imagem do dia' : 'Imagem da vida do santo' });
  }, [nav, tipo]);
  // imagem trocada: volta ao recorte que veio do servidor
  useEffect(() => {
    setFoco(ajuste.foco);
    setTam(null);
  }, [ajuste.uri, ajuste.foco]);

  // o quadro tem a proporção de onde a imagem aparece: no cartão do dia, a largura do cartão e 190 de altura; na vida
  // do santo, a largura do texto e no máximo 68% da tela. O recorte (object-position) só depende da proporção, então a
  // prévia pode ser menor que o real (cabe na tela sem rolar, e o arrasto não briga com a rolagem).
  const realL = tipo === 'dia' ? W - 2 * Espaco.l : W - 40;
  const realAImagem = tam ? (realL * tam.h) / tam.w : realL;
  const realA = tipo === 'dia' ? 190 : Math.min(realAImagem, H * 0.68);
  const k = Math.min(1, (H * 0.42) / realA);
  const largura = realL * k;
  const altura = realA * k;
  const sobra = tam ? Math.max(0, realAImagem * k - altura) : 0;

  const arrastar = Gesture.Pan()
    .runOnJS(true)
    .onBegin(() => {
      focoInicio.current = foco;
    })
    .onUpdate((e) => {
      if (sobra < 2) return;
      setFoco(Math.max(0, Math.min(100, Math.round(focoInicio.current - (e.translationY / sobra) * 100))));
    });

  const executar = async (rotulo: string, f: () => Promise<unknown>, depois?: () => void) => {
    setOcupado(rotulo);
    try {
      await f();
      await atualizar();
      depois?.();
    } catch (e: any) {
      Alert.alert('Não foi possível', String(e?.message ?? e));
    } finally {
      setOcupado(null);
    }
  };

  const salvar = () => {
    toque();
    executar('Salvando…', () => salvarFocoImagem(tipo, slug, foco), () => router.back());
  };

  const trocar = async () => {
    toque();
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9, base64: true });
    const a = r.canceled ? null : r.assets[0];
    if (!a?.base64) return;
    executar('Enviando a imagem…', () => trocarImagem(tipo, slug, a.base64!, a.mimeType ?? 'image/jpeg'));
  };

  const voltar = () =>
    Alert.alert('Tem certeza?', 'A imagem volta a ser a original do conteúdo litúrgico, com o recorte padrão, para todo mundo.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Voltar à original', style: 'destructive', onPress: () => executar('Voltando…', () => voltarImagemOriginal(tipo, slug), () => router.back()) },
    ]);

  if (!srv.conta?.admin) {
    return (
      <Fundo>
        <Aviso icone="lock.shield" texto="Só administradores ajustam as imagens." />
      </Fundo>
    );
  }

  return (
    <Fundo>
      <View style={{ flex: 1, paddingTop: Espaco.m }}>
        <Text style={{ color: c.texto, fontSize: 17, fontWeight: '700', marginHorizontal: Espaco.xl }} numberOfLines={2}>
          {p.nome || slug}
        </Text>
        <Text style={{ color: c.textoFraco, fontSize: 14, marginHorizontal: Espaco.xl, marginTop: 4, marginBottom: Espaco.m }}>
          {sobra >= 2
            ? 'Arraste a imagem para cima ou para baixo. Vale para esta celebração em todos os anos, para todo mundo.'
            : uri
              ? 'A imagem aparece inteira aqui: não há o que recortar. Dá para trocar por outra.'
              : 'Esta celebração não tem imagem. Dá para pôr uma.'}
        </Text>

        <View style={{ alignItems: 'center' }}>
          {uri ? (
            <GestureDetector gesture={arrastar}>
              <View style={{ width: largura, height: altura, borderRadius: tipo === 'dia' ? 22 : 14, overflow: 'hidden', backgroundColor: c.cartao }}>
                <Image
                  source={{ uri }}
                  style={{ width: largura, height: altura }}
                  contentFit="cover"
                  contentPosition={{ top: `${foco}%`, left: '50%' }}
                  onLoad={(e) => setTam({ w: e.source.width, h: e.source.height })}
                />
                {ocupado ? (
                  <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' }}>
                    <ActivityIndicator color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', marginTop: 8, fontWeight: '600' }}>{ocupado}</Text>
                  </View>
                ) : null}
              </View>
            </GestureDetector>
          ) : ocupado ? (
            <ActivityIndicator color={c.destaque} style={{ marginVertical: 40 }} />
          ) : null}
        </View>

        {sobra >= 2 ? (
          <Text style={{ color: c.textoFraco, fontSize: 13, textAlign: 'center', marginTop: 8 }}>
            Recorte: {foco === 0 ? 'no alto' : foco === 100 ? 'no pé' : `${foco}% do alto`}
            {foco !== FOCO_PADRAO ? '' : ' (padrão)'}
          </Text>
        ) : null}

        <Secao>
          <View style={{ gap: 10, padding: Espaco.l }}>
            {sobra >= 2 ? <Botao titulo="Salvar o recorte" icone="checkmark" onPress={salvar} desativado={!!ocupado} /> : null}
            <Botao titulo={uri ? 'Trocar por uma foto' : 'Pôr uma foto'} icone="photo.on.rectangle" tipo="secundario" onPress={trocar} desativado={!!ocupado} />
            {ajuste.ajustada ? <Botao titulo="Voltar à imagem original" icone="arrow.counterclockwise" tipo="perigo" onPress={voltar} desativado={!!ocupado} /> : null}
          </View>
        </Secao>
      </View>
    </Fundo>
  );
}

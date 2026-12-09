// Balão flutuante dos testadores (0.7.7): troca entre a versão geral e a extra do app (estado/canal.ts) sem pôr
// botão fixo em nenhuma tela, para não atrapalhar quem está testando o visual. Aparece só para quem tem a tarefa
// "Testador de versões" (e para o administrador), por cima de todas as telas.
//  - Arrastar: leva para qualquer lugar; ao soltar, gruda na borda mais próxima.
//  - Empurrar contra a borda (ou jogar com força para o lado): esconde, deixando só 20% à mostra. Um toque traz de volta.
//  - Tocar: menu com a troca de versão, "Procurar versão nova" e "Esconder o balão" (até abrir o app de novo).
// "G" = versão geral, "E" = versão extra (a que está rodando agora). A posição fica guardada no aparelho.
// Administrador (0.7.13): no menu também "Ligar/Desligar os ajustes de imagem" (estado/ajusteImagens.ts); ligado,
// o balão ganha um pontinho dourado.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { alternarAjusteImagens, useAjusteLigado } from '@/estado/ajusteImagens';
import { canalRodando, trocarCanal, type Canal } from '@/estado/canal';
import { useServidor } from '@/servidor/api';
import { Marca } from '@/tema';
import { toque } from '@/ui/base';
import { mostrarOpcoes } from '@/ui/Opcoes';

const TAM = 46;
const MARGEM = 8;
const VISIVEL = 0.2; // escondido na borda: 20% à mostra
const GUARDA = 'pf.balaoTestes';
const MOLA = { damping: 18, stiffness: 180 };

type Lado = 'esq' | 'dir';

export function BalaoTestes() {
  const { width: W, height: H } = useWindowDimensions();
  const ins = useSafeAreaInsets();
  const [oculto, setOculto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const canal = canalRodando();
  const admin = !!useServidor().conta?.admin;
  const ligado = useAjusteLigado();
  const ajustes = ligado && admin;

  const minY = ins.top + MARGEM;
  const maxY = H - ins.bottom - TAM - MARGEM;
  const x = useSharedValue(W - TAM - MARGEM);
  const y = useSharedValue(Math.round(H * 0.6));
  // onde o dedo pegou no balão (o balão segue o dedo pela posição absoluta, sem depender de onde o arrasto "começou")
  const agarreX = useSharedValue(0);
  const agarreY = useSharedValue(0);
  const escondido = useSharedValue(false);

  // posição guardada (lado, altura e se estava escondido)
  useEffect(() => {
    AsyncStorage.getItem(GUARDA)
      .then((v) => {
        if (!v) return;
        const p = JSON.parse(v) as { lado: Lado; y: number; escondido: boolean };
        escondido.value = !!p.escondido;
        x.value = p.lado === 'esq' ? (p.escondido ? -TAM * (1 - VISIVEL) : MARGEM) : p.escondido ? W - TAM * VISIVEL : W - TAM - MARGEM;
        y.value = Math.min(Math.max(p.y, minY), maxY);
      })
      .catch(() => {});
    // só ao montar e quando a tela gira
  }, [W, H]);

  const guardar = (lado: Lado, yy: number, esc: boolean) => {
    AsyncStorage.setItem(GUARDA, JSON.stringify({ lado, y: Math.round(yy), escondido: esc })).catch(() => {});
  };

  const trocar = async (c: Canal) => {
    setOcupado(true);
    const r = await trocarCanal(c);
    setOcupado(false);
    // sem extra publicada, ou extra igual à geral (o servidor manda a geral; ota.yml faz a extra acompanhar o main)
    if (r === 'sem-extra') Alert.alert('Nada de novo na extra', 'A versão extra não tem nada diferente da geral agora. O app continua na versão geral.');
    else if (r === 'ja-esta') Alert.alert('Nada novo', c === 'extra' ? 'Você já está na versão extra mais nova.' : 'Você já está na versão geral mais nova.');
    else if (r === 'erro') Alert.alert('Não foi possível trocar', 'Confira a internet e tente de novo.');
  };

  const abrirMenu = () => {
    toque();
    const outro: Canal = canal === 'extra' ? 'geral' : 'extra';
    mostrarOpcoes(canal === 'extra' ? 'Você está na versão extra' : 'Você está na versão geral', [
      { rotulo: outro === 'extra' ? 'Usar a versão extra' : 'Voltar para a versão geral', onPress: () => trocar(outro) },
      { rotulo: 'Procurar versão nova', onPress: () => trocar(canal) },
      ...(admin ? [{ rotulo: ajustes ? 'Desligar os ajustes de imagem' : 'Ligar os ajustes de imagem', onPress: alternarAjusteImagens }] : []),
      { rotulo: 'Esconder o balão até abrir o app de novo', onPress: () => setOculto(true) },
    ]);
  };

  const pan = Gesture.Pan()
    .onBegin((e) => {
      agarreX.value = e.absoluteX - x.value;
      agarreY.value = e.absoluteY - y.value;
    })
    .onChange((e) => {
      x.value = e.absoluteX - agarreX.value;
      y.value = e.absoluteY - agarreY.value;
    })
    .onEnd((e) => {
      const lado: Lado = x.value + TAM / 2 < W / 2 ? 'esq' : 'dir';
      // empurrado contra a borda (um quarto do balão para fora) ou jogado com força para o lado: esconde
      const esc = lado === 'esq' ? x.value < -TAM * 0.25 || e.velocityX < -1500 : x.value > W - TAM * 0.75 || e.velocityX > 1500;
      const alvoX = lado === 'esq' ? (esc ? -TAM * (1 - VISIVEL) : MARGEM) : esc ? W - TAM * VISIVEL : W - TAM - MARGEM;
      const alvoY = Math.min(Math.max(y.value, minY), maxY);
      x.value = withSpring(alvoX, MOLA);
      y.value = withSpring(alvoY, MOLA);
      escondido.value = esc;
      scheduleOnRN(guardar, lado, alvoY, esc);
    });

  const tap = Gesture.Tap().onEnd(() => {
    if (escondido.value) {
      const lado: Lado = x.value + TAM / 2 < W / 2 ? 'esq' : 'dir';
      x.value = withSpring(lado === 'esq' ? MARGEM : W - TAM - MARGEM, MOLA);
      escondido.value = false;
      scheduleOnRN(guardar, lado, y.value, false);
    } else scheduleOnRN(abrirMenu);
  });

  const estilo = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));

  if (oculto) return null;
  const extra = canal === 'extra';
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <Animated.View
          accessibilityRole="button"
          accessibilityLabel={extra ? 'Versão extra. Toque para trocar' : 'Versão geral. Toque para trocar'}
          style={[
            {
              position: 'absolute',
              left: 0,
              top: 0,
              width: TAM,
              height: TAM,
              borderRadius: TAM / 2,
              backgroundColor: extra ? Marca.ouro : 'rgba(52,52,64,0.88)',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.9)',
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: '#000',
              shadowOpacity: 0.3,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 8,
            },
            estilo,
          ]}>
          {ocupado ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={{ color: '#FFFFFF', fontSize: 19, fontWeight: '800' }} allowFontScaling={false}>
              {extra ? 'E' : 'G'}
            </Text>
          )}
          {ajustes ? (
            <View style={{ position: 'absolute', top: 1, right: 1, width: 12, height: 12, borderRadius: 6, backgroundColor: extra ? '#FFFFFF' : Marca.ouro, borderWidth: 1.5, borderColor: 'rgba(52,52,64,0.88)' }} />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

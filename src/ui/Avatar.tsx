// Foto da pessoa num círculo; sem foto, as iniciais do nome sobre o dourado da Comunidade.

import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Text, View } from 'react-native';

import { iniciais } from '@/estado/conta';
import { Marca } from '@/tema';

/** `aro`: cor de um aro fino em volta (delimita a foto sobre o fundo, como no alto da Hoje) */
export function Avatar({ foto, nome, tamanho = 40, aro }: { foto?: string | null; nome: string; tamanho?: number; aro?: string }) {
  const borda = {
    width: tamanho,
    height: tamanho,
    borderRadius: tamanho / 2,
    overflow: 'hidden' as const,
    ...(aro ? { borderWidth: 1.5, borderColor: aro } : null),
  };
  // com o aro, a foto ocupa o que fica dentro dele (senão sairia 1,5 pt para a direita e para baixo)
  const dentro = aro ? tamanho - 3 : tamanho;
  if (foto)
    return (
      <View style={[borda, { backgroundColor: 'rgba(127,127,127,0.15)' }]}>
        <Image source={{ uri: foto }} style={{ width: dentro, height: dentro }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
      </View>
    );
  return (
    <View style={[borda, { backgroundColor: Marca.ouro, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#FFFFFF', fontSize: Math.round(tamanho * 0.38), fontWeight: '700' }} allowFontScaling={false}>
        {iniciais(nome) || '?'}
      </Text>
    </View>
  );
}

export type FotoEscolhida = { uri: string; base64: string; tipo: string };

/** Foto da galeria, recortada quadrada no próprio seletor do sistema (o servidor reduz para 320 px) */
export async function escolherFotoPerfil(): Promise<FotoEscolhida | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
  const a = r.canceled ? null : r.assets[0];
  if (!a?.base64) return null;
  return { uri: a.uri, base64: a.base64, tipo: a.mimeType ?? 'image/jpeg' };
}

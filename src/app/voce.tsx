// "Você": o que é da pessoa num lugar só. Abre pelo círculo da foto no alto da Hoje (só com conta; sem conta o
// círculo leva a Entrar ou criar conta). No alto, foto, nome e @usuário (o toque abre o Perfil, app/conta.tsx);
// depois os favoritos (os mesmos do Rezar), os vistos recentemente, as comissões, a Administração (quem tem tarefas
// no app) e os Ajustes. Favoritos e recentes ficam no aparelho e, com conta, também na conta (estado/sincronia.ts).

import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { ehEquipe, textoTarefas, useConta } from '@/estado/conta';
import { abrirSalvo, limparRecentes, useSalvos } from '@/estado/favoritos';
import { Espaco, Quadrado, fonteTitulo, usePaleta } from '@/tema';
import { Avatar } from '@/ui/Avatar';
import { Aviso, Fundo, Icone, Linha, Secao, toque } from '@/ui/base';

export default function TelaVoce() {
  const router = useRouter();
  const c = usePaleta();
  const conta = useConta();
  const salvos = useSalvos();
  const comissoes = (conta?.comissoes ?? []).map((x) => (x.coordenador ? `${x.nome} (coordenação)` : x.nome));

  const limpar = () =>
    Alert.alert('Tem certeza?', 'A lista de vistos recentemente fica vazia. Os favoritos continuam.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Limpar', style: 'destructive', onPress: limparRecentes },
    ]);

  return (
    <Fundo>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingTop: Espaco.m }}>
        {conta ? (
          <Pressable
            onPress={() => {
              toque();
              router.push('/conta');
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, alignItems: 'center', gap: 4, marginBottom: Espaco.xl })}
            accessibilityRole="button"
            accessibilityLabel={`Seu perfil: ${conta.nome}`}>
            <Avatar foto={conta.foto} nome={conta.nome} tamanho={84} />
            <Text style={{ color: c.texto, ...fonteTitulo(23), marginTop: 8, textAlign: 'center', marginHorizontal: Espaco.xl }} numberOfLines={2}>
              {conta.nome}
            </Text>
            <Text style={{ color: c.textoFraco, fontSize: 15 }} numberOfLines={1}>
              {[conta.usuario ? `@${conta.usuario}` : '', textoTarefas(conta)].filter(Boolean).join(' · ')}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
              <Text style={{ color: c.destaque, fontSize: 15, fontWeight: '600' }}>Ver e editar o perfil</Text>
              <Icone nome="chevron.right" cor={c.destaque} tamanho={12} />
            </View>
          </Pressable>
        ) : (
          <Secao>
            <Linha
              titulo="Entrar ou criar conta"
              sub="Para quem participa da Comunidade (o app funciona sem conta)"
              icone="person.crop.circle"
              quadrado={Quadrado.azul}
              onPress={() => router.push('/entrar')}
              ultimo
            />
          </Secao>
        )}

        <Secao titulo="Meus favoritos">
          {salvos.favoritos.length ? (
            salvos.favoritos.map((f, i) => (
              <Linha key={f.arquivo + (f.desde ?? '')} titulo={f.titulo} icone="star.fill" onPress={() => abrirSalvo(f)} ultimo={i === salvos.favoritos.length - 1} />
            ))
          ) : (
            <Aviso icone="star" texto="Toque na estrela no alto de um texto, oração ou jornada para guardar aqui." />
          )}
        </Secao>

        <Secao titulo="Vistos recentemente">
          {salvos.recentes.length ? (
            <>
              {salvos.recentes.map((f) => (
                <Linha key={f.arquivo + (f.desde ?? '')} titulo={f.titulo} icone="clock.arrow.circlepath" onPress={() => abrirSalvo(f)} />
              ))}
              <Linha titulo="Limpar a lista" icone="trash" corIcone={c.textoFraco} onPress={limpar} seta={false} ultimo />
            </>
          ) : (
            <Aviso icone="clock.arrow.circlepath" texto="Os textos que você abrir aparecem aqui." />
          )}
        </Secao>

        <Secao>
          {conta ? (
            <Linha titulo="Suas comissões" sub={comissoes.length ? comissoes.join(', ') : 'Nenhuma por enquanto'} icone="person.2" onPress={() => router.push('/sua-comissao')} />
          ) : null}
          {ehEquipe(conta) ? <Linha titulo="Administração" sub={conta ? textoTarefas(conta) : undefined} icone="lock.shield" onPress={() => router.push('/admin')} /> : null}
          <Linha titulo="Ajustes" icone="gearshape" onPress={() => router.dismissTo('/ajustes')} ultimo />
        </Secao>
        <View style={{ height: 40 }} />
      </ScrollView>
    </Fundo>
  );
}

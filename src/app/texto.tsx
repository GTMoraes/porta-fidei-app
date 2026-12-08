import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';

import { useAjustandoImagens, useImagemAjustada } from '@/estado/ajusteImagens';
import { alternarFavorito, ehFavorito, registrarRecente, useSalvos } from '@/estado/favoritos';

import { montarArquivo } from '@/conteudo/montar';
import { imagemDataUri, imagemDoSanto } from '@/conteudo/pacote';
import { prepararRosario } from '@/conteudo/rosario';
import { htmlBotaoMartirologio } from '@/liturgia/martirologio';
import { Leitor } from '@/ui/Leitor';

// Figuras do Rosário, na ordem em que aparecem em cada arquivo (o original preenchia por código)
const FIGURAS_ROSARIO: Record<string, string[]> = {
  'rosario/misterios_alegria': ['anunciacao', 'visitacao', 'natividade', 'apresentacao', 'entredoutores'],
  'rosario/misterios_luz': ['batismo', 'bodas', 'pregacao', 'transfiguracao', 'eucaristia'],
  'rosario/misterios_dor': ['agonianohorto', 'flagelacao', 'espinhos', 'cruzcarregada', 'crucificacao'],
  'rosario/misterios_gloria': ['ressureicao', 'ascencao', 'pentecostes', 'assuncao', 'coroacao'],
};

export default function Texto() {
  const { arquivo, titulo, desde, ate, imagem, busca, mart } = useLocalSearchParams<{ arquivo: string; titulo?: string; desde?: string; ate?: string; imagem?: string; busca?: string; mart?: string }>();
  const nav = useNavigation();
  const [corpo, setCorpo] = useState<string | null>(null);
  // favoritos e recentes (o Martirológio e os textos sem título ficam de fora)
  const salvos = useSalvos();
  const item = { arquivo, titulo: titulo ?? '', desde: desde || undefined, ate: ate || undefined };
  const guardavel = !!titulo && !mart && !arquivo?.startsWith('evangelho/');
  // vida do santo: a imagem que o administrador trocou ou recortou (0.7.13, estado/ajusteImagens.ts)
  const slugSanto = arquivo?.startsWith('santos/') ? arquivo.slice(7) : undefined;
  const ajuste = useImagemAjustada('santo', slugSanto);
  const ajustando = useAjustandoImagens() && !!slugSanto;
  useEffect(() => {
    if (guardavel) registrarRecente(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arquivo, desde]);

  useEffect(() => {
    nav.setOptions({ title: '' });
    (async () => {
      const m = await montarArquivo(arquivo, desde || undefined, ate || undefined);
      let html = m.faltando.length ? '<p class="c"><span class="lacuna">Este texto não está no pacote de conteúdo instalado.</span></p>' : m.corpo;

      // Rosário: títulos, meditação, leitura e virtude, jaculatória e o contador de Ave-Marias (ver rosario.ts)
      html = prepararRosario(arquivo, html);
      // figuras do Rosário
      const figuras = FIGURAS_ROSARIO[arquivo];
      if (figuras) {
        const uris = await Promise.all(figuras.map((f) => imagemDataUri(`rosario/${f}`)));
        let i = 0;
        html = html.replace(/<img[^>]*>/g, () => {
          const u = uris[i++];
          return u ? `<img src="${u}" style="display:block;width:70%;max-width:280px;margin:14px auto"/>` : '';
        });
      }

      // foto do santo no topo: a maior que houver (imagemDoSanto). Pintura em pé não passa de 68% da tela (o rosto,
      // perto do alto, fica à vista); foto pequena não estica além do dobro do tamanho dela (ficava borrada).
      const rel = imagemDoSanto(arquivo, imagem);
      const img = ajuste.uri ?? (rel ? await imagemDataUri(rel) : undefined);
      // administrador com os ajustes de imagem ligados: o botão leva à tela de ajuste (Leitor, pf://ajustar-imagem/)
      const botao = ajustando
        ? `<p style="text-align:center;margin:0 0 18px"><a href="pf://ajustar-imagem/santo/${slugSanto}" data-titulo="${(titulo ?? '').replace(/"/g, '&quot;')}" style="display:inline-block;padding:7px 16px;border-radius:16px;border:1px solid currentColor;font:600 14px -apple-system,system-ui,sans-serif">${img ? 'Ajustar imagem' : 'Pôr uma imagem'}</a></p>`
        : '';
      if (img)
        html =
          `<img src="${img}" style="display:block;width:100%;max-height:68vh;object-fit:cover;object-position:50% ${ajuste.foco}%;margin:0 auto 18px;border-radius:14px" onload="if(this.naturalWidth&&this.naturalWidth<300)this.style.width=Math.min(this.naturalWidth*2,this.parentNode.clientWidth)+'px'"/>` +
          botao +
          html;
      else html = botao + html;
      // Santo do dia: no fim, o botão para os outros santos do Martirológio (abre a página deles)
      if (mart) html += htmlBotaoMartirologio(mart);
      setCorpo(html);
    })();
  }, [arquivo, desde, ate, imagem, mart, nav, ajuste.uri, ajuste.foco, ajustando]);

  return (
    <Leitor
      corpo={corpo}
      titulo={titulo || undefined}
      busca={busca || undefined}
      favorito={guardavel ? { ativo: ehFavorito(salvos, item), alternar: () => alternarFavorito(item) } : undefined}
    />
  );
}

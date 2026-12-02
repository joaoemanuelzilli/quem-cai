# Quem cai?

Chance de rebaixamento de cada time na última rodada do Brasileirão 2026, recalculada ao vivo a cada gol, expulsão e cartão dos jogos simultâneos.

**No ar em [quem-cai.vercel.app](https://quem-cai.vercel.app)**

![Painel antes de a bola rolar, com a chance de queda de Corinthians, Mirassol, Botafogo, Inter e Grêmio](docs/img/pre-jogo.png)

## O problema

Em 2 de dezembro de 2026 os dez jogos da 38ª rodada começaram no mesmo horário, 21h30. Remo e Chapecoense já estavam rebaixados e sobravam duas vagas no Z4 para cinco clubes, quatro deles entre os maiores do país:

| Pos. | Time | Pontos | Vitórias | Saldo | Jogo da rodada |
|---:|---|---:|---:|---:|---|
| 14 | Corinthians | 44 | 11 | 0 | Remo (fora) |
| 15 | Mirassol | 44 | 11 | −7 | Grêmio (fora) |
| 16 | Botafogo | 43 | 11 | −12 | Santos (fora) |
| 17 | Internacional | 41 | 10 | −7 | Cruzeiro (fora) |
| 18 | Grêmio | 41 | 10 | −9 | Mirassol (casa) |

Calcular a chance de cada um cair antes da rodada é conta conhecida: listam-se as combinações de resultados e conta-se em quantas cada time termina entre os quatro últimos. O que este projeto faz é repetir essa conta durante os jogos. Um gol em Belo Horizonte muda a situação de quem joga em Porto Alegre, e o painel mostra isso segundos depois.

## O que o painel mostra

- **Chance de cair** de cada um dos cinco. Os escudos ficam pendurados num campo: quanto mais baixo o escudo, mais perto da Série B. Quando o destino de um time vira certeza matemática o painel escreve "Livre" ou "Caiu"
- **Jogos que decidem**, com placar, minuto, autores dos gols e expulsões
- **Minuto a minuto**: a curva de cada time ao longo da noite. Arrastar o dedo no gráfico leva o painel inteiro de volta àquele minuto
- **O que cada gol mudou**: a lista dos lances da noite com o efeito de cada um, por exemplo "Gol do Cruzeiro: Inter de 46% para 75%"
- **Chance de cair conforme o próprio jogo**: o que acontece com cada time se ele vencer, empatar ou perder
- **Quem cai junto**: as duplas mais prováveis
- **Parte de baixo da tabela** com os placares do momento
- A disputa nos **cartões** entre Grêmio e Mirassol, explicada mais abaixo

<p>
  <img src="docs/img/ensaio-painel.png" alt="Painel completo durante um ensaio com placares fictícios" width="68%">
  <img src="docs/img/ensaio-celular.png" alt="Painel no celular durante o ensaio" width="27%">
</p>

<sub>As duas capturas acima são de um ensaio com placares fictícios (`?ensaio` na URL), usado para testar o painel antes dos jogos.</sub>

## Como funciona

```mermaid
flowchart LR
  ESPN[Placar da ESPN] -->|no máximo uma chamada a cada 5 s| API["/api/live (borda do Vercel)"]
  API -->|JSON enxuto, em cache| LEITURA
  ESPN -.->|plano B, direto do navegador| LEITURA
  subgraph Navegador
    LEITURA[Leitura dos lances] --> ESTADO[Estado da rodada em qualquer minuto]
    ESTADO --> GOLS[Placares possíveis de cada jogo]
    GOLS --> CENARIOS[Enumeração dos cenários e desempate]
    CENARIOS --> PAINEL[Painel]
  end
```

Não há banco de dados nem servidor guardando estado. A função `/api/live` busca o placar na ESPN, descarta o que o site não usa (a resposta cai de mais de 100 kB para poucos kB) e deixa a resposta em cache na borda por cinco segundos. Mil pessoas com o site aberto geram a mesma carga na fonte que uma. Se a função falhar, o navegador busca direto na ESPN, que aceita chamadas de qualquer origem.

Todo o cálculo roda no navegador de quem está assistindo. O motor é TypeScript puro, sem dependências, e é o mesmo código usado pelos testes.

### Só cinco times e quatro jogos importam

Inter e Grêmio chegam no máximo a 44 pontos com 11 vitórias. O Coritiba já tem 46. O Vitória tem 44 com 12 vitórias, e número de vitórias é o primeiro critério de desempate, então a dupla Gre-Nal nunca passa o Vitória. Sem os dois gaúchos acima dele, o Vitória não tem como terminar entre os dois últimos do grupo. Sobram Corinthians, Mirassol, Botafogo, Inter e Grêmio, que jogam em quatro partidas (Grêmio e Mirassol se enfrentam). Um teste automatizado confere esse raciocínio contra a tabela.

### Os placares possíveis de cada jogo

Cada time marca gols seguindo um processo de Poisson. Três coisas definem a média de gols que ainda podem sair:

1. **A força dos times.** A média de gols de cada lado no jogo inteiro foi calibrada pelas cotações do mercado de apostas antes da rodada (`scripts/calibrar.ts`): procura-se o par de médias que reproduz as probabilidades de vitória, empate e derrota embutidas nas cotações. É a melhor estimativa pública disponível, porque já considera desfalques, mando e momento
2. **O tempo que falta.** A média restante encolhe conforme o relógio anda, com um pouco mais de peso no segundo tempo (cerca de 56% dos gols saem depois do intervalo) e contando os acréscimos
3. **Expulsões.** Com um jogador a menos o time passa a marcar cerca de um terço a menos e o adversário um quarto a mais, valores da literatura (Vecer, Kopriva e Ichiba, 2009)

O resultado é uma lista de placares finais possíveis para cada jogo, cada um com sua probabilidade. Antes de a bola rolar são mais de 200 placares por jogo.

### A enumeração

Para cada combinação de placares finais dos quatro jogos o motor monta a classificação dos cinco, aplica os critérios de desempate e anota quem ficou nas duas últimas posições. A probabilidade da combinação é o produto das probabilidades dos quatro placares.

A força bruta passaria por 2,7 bilhões de combinações antes do apito inicial, inviável a cada atualização num celular. Dois cortes resolvem:

- Placares com chance desprezível (um 9 a 7, por exemplo) são descartados até o limite de 0,001% de probabilidade por jogo
- Três jogos são enumerados placar a placar e o quarto, o do Corinthians, entra de forma analítica. Fixado o que aconteceu nos outros três, só importa em qual faixa da classificação o Corinthians termina: abaixo dos dois piores, entre eles ou acima. A probabilidade de cada faixa sai de uma soma acumulada com busca binária

Com isso a previsão do pré-jogo cobre 107 milhões de cenários em cerca de 30 ms, e fica mais rápida a cada minuto porque sobram menos placares possíveis. O resultado é idêntico ao da força bruta, e há um teste que compara os dois.

### Desempate, cartões e sorteio

O regulamento desempata por vitórias, saldo de gols, gols pró, confronto direto (só entre dois clubes), menos cartões vermelhos, menos cartões amarelos e sorteio. O motor aplica todos.

Os três primeiros entram na própria ordenação. O confronto direto entre os cinco ameaçados está tabelado em `engine/dados.ts` a partir dos resultados do campeonato.

O caso que mais pesa é Grêmio x Mirassol. Se o Grêmio vencer por um gol de diferença, por qualquer placar, os dois terminam com 44 pontos, 11 vitórias, saldo −8 e o mesmo número de gols marcados. O confronto direto também fica igual, porque o Mirassol venceu por 2 a 1 no primeiro turno. A decisão vai para os cartões da temporada: 10 vermelhos para cada um e 96 amarelos do Grêmio contra 95 do Mirassol antes da rodada. Um amarelo a mais durante o próprio jogo pode trocar o rebaixado, e se os amarelos também empatarem a CBF sorteia.

O modelo trata isso assim: os cartões já mostrados no jogo entram na contagem e os que ainda podem sair seguem Poisson com a média do campeonato. Daí sai a probabilidade de cada um levar a melhor, com o sorteio valendo 50%. Antes da rodada, a chance de a última vaga ser decidida nos cartões ou no sorteio era de 9,5%.

### O relógio da rodada e a volta no tempo

Como os dez jogos começam juntos, todos cabem numa régua só. O minuto de cada lance vira um "minuto virtual" que achata os acréscimos (`engine/clock.ts`). Com isso o estado da rodada em qualquer instante é uma função pura dos lances até ali: basta filtrar os gols e cartões anteriores àquele minuto e recalcular.

É o que alimenta o gráfico minuto a minuto e a volta no tempo sem guardar histórico em lugar nenhum. Quem abre o site aos 40 do segundo tempo vê a curva da noite inteira, reconstruída no próprio aparelho.

## Validação

`npm test` roda 17 testes. Os principais:

- A enumeração rápida dá o mesmo resultado que a força bruta em cinco estados de jogo diferentes, com tolerância de 10⁻⁹
- Uma simulação de Monte Carlo independente, que sorteia placares direto das médias de Poisson sem passar pelo motor, chega às mesmas probabilidades
- Com todos os jogos encerrados o resultado é certo, inclusive nos cenários decididos por um cartão amarelo e no que termina em sorteio
- "Livre" e "Caiu" só aparecem quando é matemático. O teste cobre o caso do time que vence por três gols aos 40 do segundo tempo: a chance some da tela, mas ainda não é certeza
- A leitura do placar é testada com respostas reais da ESPN: jogo no segundo tempo, acréscimos, expulsão, gol contra e jogo encerrado
- Em qualquer minuto da noite a soma das chances dos cinco é exatamente dois rebaixados

### Comparação com o que foi publicado

| Time | Quem cai? (pré-jogo) | Publicado pela ESPN em 30/11 |
|---|---:|---:|
| Internacional | 75,3% | 84,9% |
| Grêmio | 56,6% | 62,9% |
| Botafogo | 50,8% | 40,3% |
| Mirassol | 17,4% | 11,8% |
| Corinthians | 0,005% | menos de 1% |

A ordem é a mesma e os números diferem por um motivo conhecido: a força atribuída a cada time. As cotações usadas aqui davam ao Botafogo só 22,5% de chance de vencer o Santos na Vila Belmiro, e modelos baseados em retrospecto costumam ser mais generosos com o visitante. Como Inter e Grêmio só escapam vencendo e o Botafogo se salva sozinho com uma vitória, qualquer diferença nessas três probabilidades se espalha pela tabela inteira.

## Decisões de projeto

- **Enumeração exata em vez de simulação.** Uma simulação com 100 mil rodadas tem ruído de alguns décimos de ponto percentual, e os números tremeriam na tela sem que nada tivesse acontecido em campo. A enumeração dá sempre o mesmo número para o mesmo estado
- **Cálculo no navegador.** Sem servidor de cálculo não há fila, custo nem ponto único de falha na hora de maior audiência. O preço é o orçamento de processamento de um celular, e foi isso que levou à enumeração com soma acumulada
- **Histórico reconstruído a partir dos lances.** Dispensa banco de dados e funciona para quem chega no meio da rodada. O gráfico calcula um ponto a cada três minutos mais os dois lados de cada lance, em fatias de 20 ms para não travar a tela
- **Cache na borda.** A fonte nunca recebe mais que uma chamada a cada cinco segundos, com qualquer audiência
- **Dados que voltam no tempo são ignorados.** Se uma resposta chega mais atrasada que a anterior (cache velho, falha da fonte) ela é descartada. Gol anulado pelo VAR é tratado: o placar oficial sempre vale mais que a soma dos lances
- **Certeza só quando é matemática.** Uma checagem separada, que olha para o que é possível e não para o que é provável, decide quando escrever "Livre" ou "Caiu"

## Limitações

- O placar da ESPN chega com alguns segundos de atraso em relação ao estádio, e o minuto de um lance às vezes é corrigido depois
- As médias de gols vêm das cotações de antes da rodada e não mudam com o jeito do jogo. O modelo não sabe que um time está pressionando, só o placar, o relógio e as expulsões
- Os gols dos dois times num jogo são tratados como independentes, e os jogos como independentes entre si. Na prática um time que precisa do resultado se expõe mais quando fica sabendo de um gol em outro estádio
- Só há contagem de cartões para Grêmio e Mirassol. Um empate completo entre outro par cujo confronto direto também esteja igual (só Inter e Grêmio) entra como 50% para cada lado. O mesmo vale para empates entre três ou mais clubes, em que o regulamento pula o confronto direto. Somados, esses casos aparecem em 0,1% dos cenários e mexem no máximo 0,06 ponto percentual na chance de qualquer time
- É uma estimativa estatística feita por um torcedor, sem vínculo com CBF, clubes ou ESPN

## Rodando

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 17 testes do motor
npm run build      # gera web/dist
npm run calibrar   # refaz a calibração das médias de gols a partir das cotações
```

`http://localhost:5173/?ensaio` roda uma noite fictícia inteira em cerca de dois minutos, e `?ensaio=70` congela num minuto. Em desenvolvimento não existe `/api/live`, então o site usa o plano B e lê a ESPN direto.

## Estrutura

```
engine/           motor de cálculo, sem dependências
  dados.ts        tabela antes da rodada, jogos, confrontos diretos e cartões
  clock.ts        minuto virtual da rodada
  model.ts        placares possíveis de um jogo em andamento
  relegation.ts   enumeração dos cenários e critérios de desempate
  replay.ts       estado da rodada em qualquer minuto
  table.ts        classificação em tempo real
  espn.ts         leitura do placar da ESPN
api/live.ts       função de borda: busca, enxuga e deixa em cache
web/              painel (Vite e TypeScript, sem framework)
scripts/          calibração pelas cotações
test/             testes do motor e da leitura, com respostas reais da ESPN
```

## Stack

TypeScript, Vite, SVG e CSS escritos à mão, função de borda no Vercel. Nenhuma dependência em produção: o que vai para o navegador pesa 13 kB de JavaScript e 4 kB de CSS comprimidos.

Os escudos pertencem aos respectivos clubes e aparecem aqui só para identificá-los.

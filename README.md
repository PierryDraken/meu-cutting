# Meu Cutting

Acompanhamento de dieta, nutrição e atividades físicas. HTML, CSS e JavaScript puros, sem dependências, sem servidor e sem APIs.

## Rodar no computador
Descompacte e abra `index.html` no navegador.

## Publicar no GitHub Pages
1. Crie um repositório no GitHub (no plano gratuito, ele precisa ser público).
2. Em **Add file → Upload files**, envie o *conteúdo* da pasta `meu-cutting` (o `index.html` deve ficar na raiz). Faça o commit.
3. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)` e salve.
4. Aguarde o endereço aparecer (`https://SEU-USUARIO.github.io/NOME-DO-REPO/`).

Só o código fica público; seus registros ficam no seu navegador.

## Instalar no Android (PWA)
1. Abra o endereço publicado no **Chrome** e espere a tela carregar por completo.
2. Menu **⋮ → Adicionar à tela inicial → Instalar** (ou **Instalar app**, conforme a versão).
3. Abra pelo ícone **Cutting**. Depois da primeira abertura com internet, funciona offline.

Atualizações: publique os arquivos novos e abra o app com internet. Ao criar, renomear ou remover arquivos, atualize a lista `FILES` e aumente `VERSION` em `sw.js`.

## Musculação (diário de treinos)
**Treino → Musculação → + Registrar treino:** nome, músculos trabalhados, data e observações (opcional).
- Histórico por semana, do mais recente para o mais antigo; edite ou exclua quando quiser.
- Cada registro conta como um treino na meta semanal.
- Registros do formato anterior continuam salvos; os de um mesmo dia contam como um treino. Ao editar um deles, os exercícios vão para as observações.

## Cardio e passos
Em **Treino**:
- **Metas semanais** (segunda a domingo) de minutos de cardio e de passos. Mudar a meta vale da semana atual em diante.
- **Cardio:** modalidade, duração, data e observação (distância e kcal opcionais).
- **Passos:** quantidade e data. Estimativa: `passos × 0,70 m × peso × 0,5 kcal/kg/km`.
- No Resumo semanal, os passos aparecem em linha própria e são somados ao gasto de Harris-Benedict. O cardio não é somado. O gasto diário não muda.
- Atenção: o nível de atividade pode já incluir parte dos passos.

## Gasto energético
- **Treino → Gasto energético** (no fim da tela): sexo biológico, idade (18–100), peso, altura e nível de atividade. Recalcula e salva sozinho.
- Fórmula de Harris-Benedict revisada (1984). `GET = TMB × fator` e `semana = GET × 7`.
- **Resumo → Diário / Semanal:** calorias planejadas na dieta x gasto estimado. A semana vai de segunda a domingo e soma cada dia, com as trocas daquele dia.
- Não há um plano fixo por dia da semana. Dias sem registro usam o plano atual.
- O peso da calculadora é separado do histórico de peso em Evolução.

## Meu Perfil e adesão semanal
Na aba **Perfil**: nome, objetivo e limite semanal de refeições livres (qualquer número inteiro).

**Adesão = % de refeições cumpridas − 5 por dia fora da meta − 10 por refeição livre acima do limite** (0 a 100).
- Cumpridas ÷ (cumpridas + não cumpridas). Hoje, só entram as já marcadas.
- Cada refeição livre dentro do limite cobre uma não marcada do mesmo dia e não conta contra a meta. A que passa do limite perde 10 pontos e suas calorias contam na meta do dia.
- Meta com margem de 5%: perder peso penaliza acima; ganhar massa, abaixo; manter, ambos. Só vale depois que você salvar suas metas (Evolução).
- Mudanças no limite e no objetivo valem para a semana atual em diante. Mudanças na dieta e na meta valem de hoje em diante.
- O acompanhamento começa na criação do perfil; semanas anteriores a isso não têm nota.
- Corrigir um registro antigo atualiza a nota daquela semana.

## Refeições livres
No **Resumo**, abaixo das refeições do dia: **+ Adicionar refeição livre** (nome, dia e kcal estimadas).
- A lista mostra a semana (segunda a domingo) da data selecionada. Para ver semanas anteriores, volte a data.
- Na visão **Semanal**: dieta planejada + refeições livres = consumo considerado, comparado com o gasto semanal (déficit ou superávit).
- Nada é descontado automaticamente: se a refeição livre substituiu uma planejada, as duas entram no total semanal.
- Não entram em macros, no consumo diário nem nas médias da Evolução.

## Meus alimentos
Em **Dieta → Meus alimentos**:
- **+ Adicionar alimento:** nome, kcal, proteínas, carboidratos e gorduras por 100 g.
- **Medidas caseiras:** quantas quiser, com o peso em gramas de 1 unidade de cada uma. Edite ou exclua quando precisar.
- **Originais** (da demonstração): nome e nutrientes protegidos; só as medidas podem ser ajustadas.
- Medidas ou alimentos em uso no plano não podem ser excluídos. O histórico registrado nunca muda.
- "Remover dados demonstrativos", "Recarregar demonstração" e "Apagar todos os dados" (tela Dados) continuam afetando alimentos: exporte um backup antes.

## Seus dados
- Ficam no LocalStorage **deste navegador e deste endereço**. O arquivo aberto no computador, o site publicado e o celular têm dados separados.
- Para levar de um lugar a outro: **Dados → Exportar backup** e depois **Restaurar** no destino.
- Faça backup com frequência.

## Roteiro de teste
| Passo | Resultado esperado |
|---|---|
| Resumo → "Comi" no Almoço demo | calorias e macros sobem |
| Resumo → +300 ml | barra de água avança |
| Dieta → Alimentos → novo alimento com "gramas por colher" | a medida "colher" aparece ao usá-lo |
| Dieta → + refeição → + alimento → + opção | refeição com alternativas |
| Trocas → Jantar → Um alimento → frango por patinho, mesmas calorias | 109 g; a batata-doce não muda |
| Trocas → Trocar só neste dia → avance um dia | o outro dia segue o plano |
| Treino → registrar cardio e um treino | aparecem no Resumo |
| Evolução → Editar metas e Registrar peso | gráfico, médias e histórico atualizam |
| Evolução do Peso → trocar o período, editar e excluir uma pesagem | gráfico e médias acompanham |
| Relatório Semanal sem marcar refeições | "Dados incompletos"; o planejado não vira consumido |
| Dados → Exportar → Apagar tudo → Restaurar | tudo volta |

Testes automáticos: abra `tests/tests.html` ou rode `node tests/run.js`.

## Como os cálculos funcionam
- Nutrientes são guardados **por 100 g**: `valor = por100g × gramas ÷ 100`.
- `gramas = quantidade × gramas da medida` (unidade, colher, concha). Sem peso cadastrado, a medida não fica disponível.
- Troca equivalente: iguala calorias, proteína, carboidrato ou gordura; arredonda para 1 g ou 0,25 medida.
- "≈ estimado" indica nutriente ou peso de medida estimado.
- Ao marcar "Comi", os valores são fotografados: mudar o plano depois não altera o histórico.
- Calorias de cardio são só informativas.

## Evolução do Peso
Em **Evolução → Evolução do Peso**: peso, data e observação, com edição e exclusão, sem limite de registros. Pode haver mais de uma pesagem no mesmo dia; todas entram na média.
- Média semanal (segunda a domingo) só com as pesagens existentes.
- A comparação é com a semana imediatamente anterior. "Estabilidade" = diferença menor que 0,2 kg.
- O peso registrado aqui não altera o peso usado em Gasto energético.
- Os pesos antigos (um por dia) foram movidos para essa lista na primeira abertura. A cópia de antes fica em `meucutting:antes-peso:<usuário>` no navegador.

## Relatório Semanal
Em **Evolução → Relatório Semanal** (ou pelos botões no Resumo), com a lista das semanas anteriores.
- "Registradas" = refeições marcadas como consumidas + refeições livres. Um dia é **completo** quando todas as refeições planejadas foram marcadas (ou trocadas por uma livre). Diferença e déficit com menos de 7 dias completos aparecem como parciais.
- Gasto = Harris-Benedict de cada dia + calorias dos passos. O cardio não é somado. São estimativas.
- O app guarda, por dia, o plano e o gasto calculado. Dias passados não mudam quando você altera a dieta, o perfil ou as metas. Registros feitos depois (refeição, peso, cardio, passos) continuam contando na semana deles.
- Semanas anteriores a esta versão não têm plano nem gasto guardados, e o relatório informa isso. Na semana da atualização, os dias já passados usam o plano do momento da atualização.
- A aderência é a mesma do Meu Perfil.

## Refeição livre no lugar de uma planejada
No Resumo, toque em **Livre** na refeição, ou em **+ Adicionar refeição livre** e escolha "Substituir uma refeição planejada".
- A refeição planejada continua na dieta, não conta como consumida e conta como cumprida na adesão. As calorias da livre entram no consumo.
- Substituições também contam no limite semanal de refeições livres do perfil; a penalidade existente só vale para o que passar do limite.
- **Desfazer** restaura a refeição planejada e mantém a livre como avulsa. Para apagá-la, use ✕.

## Mascote (aba Pet)
- O dia vale com 80% de adesão ou mais (a mesma conta do Meu Perfil, aplicada ao dia) e é contado depois que termina. Precisa de perfil criado.
- Dia sem refeição a avaliar não soma nem interrompe.
- Dentro de uma fase, recorde e recompensas (7, 15, 30, 60 e 100 dias seguidos) não diminuem. Uma fase nova começa um ciclo novo.

## Minhas Fases (ciclos)
- **Criar não inicia.** A fase fica em "Não iniciadas" até você tocar em **Iniciar fase** e confirmar. A data de início efetiva é o dia da confirmação; a duração planejada é mantida.
- Só uma fase fica ativa. Iniciar outra encerra e arquiva a atual.
- **É arquivado:** pesagens, refeições consumidas e livres, musculação, cardio, passos, água, relatórios semanais, aderência e a sequência/recompensas do mascote. Os registros são movidos para o arquivo da fase (o que é anterior à primeira fase fica em "Registros sem fase").
- **Continua:** alimentos, dieta, quantidades, substituições, perfil, metas, gasto energético e nome do mascote.
- Na janela de confirmação você escolhe se os registros de hoje ficam na fase nova ou vão para a anterior.
- Datas anteriores ao início da fase atual não aceitam novos registros. Fases arquivadas são só para consulta.
- A fase ativa encerra sozinha depois do término planejado; os registros continuam ativos até você iniciar a próxima.
- Fases em andamento criadas em versões anteriores continuam ativas. A atualização não arquiva nada.

## Dashboard
Tela inicial (a aba Resumo continua igual). Ela só lê os registros das outras abas e mostra a fase ativa; cada cartão é um atalho. A meta diária de passos é a meta semanal dividida por 7.

## Cores das abas
`js/theme.js` calcula um azul por aba a partir da quantidade de abas em `ROUTES` (`js/app.js`). Para criar uma aba, basta incluí-la em `ROUTES`: os tons são redistribuídos sozinhos. No celular a barra tem 5 colunas; com mais de 10 abas, ajuste `.nav` no CSS (hoje são 10).

## Dados demonstrativos
Marcados com **DEMO**. Nutrientes da TACO 4ª ed. (NEPA/UNICAMP), conferidos em reproduções online (tabelatacoonline.com.br; batata-doce em solufition.com.br). Pesos de medidas caseiras são estimativas. Metas e histórico são fictícios e não são recomendação nutricional.

## Estrutura
```
index.html
css/styles.css
js/util.js        datas, números, escape de HTML
js/nutrition.js   cálculos (funções puras)
js/seed.js        dados demonstrativos
js/storage.js     LocalStorage, validação, backup
js/report.js      médias de peso e relatório semanal
js/pet.js         sequência e recompensas do mascote
js/phases.js      fases e relatório final
js/cycles.js      início de fase e arquivamento
js/theme.js       um azul por aba
js/ui.js          formulários e componentes
js/views/*.js     uma tela por arquivo (foods.js = Meus alimentos)
js/app.js         navegação, eventos e registro do service worker
manifest.json     dados de instalação (PWA)
sw.js             cache para uso offline
icons/            ícones do app
tests/            testes automáticos
```

## Múltiplos usuários (futuro)
Cada usuário já tem sua própria chave (`meucutting:user:<id>`) e há um índice em `meucutting:meta`. Ainda não há tela de troca de usuário nem autenticação; para sincronizar entre aparelhos, será preciso um servidor, substituindo `js/storage.js`.

## Limitações desta entrega
Sem sincronização entre aparelhos e sem lembretes/notificações. A instalação e o modo offline exigem o site publicado (https); abrindo o arquivo direto, o app funciona sem eles.

## Dieta por dia da semana
Em **Dieta**, escolha Seg a Dom. Cada dia tem suas refeições, opções e totais; no fim da tela há a semana somada.
- **Copiar dia / Colar dia** e **Copiar refeição / Colar refeição** (em outro dia, horário ou no lugar de outra). Substituir sempre pede confirmação.
- Na primeira abertura, a dieta anterior é copiada para os sete dias. A cópia dos dados de antes fica em `meucutting:antes-semana:<usuário>` no navegador.
- Trocas "só neste dia" continuam ligadas à data.

## Biblioteca de alimentos
607 alimentos, por 100 g, em `js/library.js`. Só os que você usa são copiados para os seus dados (e para o backup).
- TACO, 4ª ed. (NEPA/UNICAMP, 2011): alimentos `t_*`.
- TBCA (USP/FoRC), para o que a TACO não traz: alimentos `b_*`, obtidos de compilação de terceiros (github.com/jh-ennifer/macros-api).
- Medidas caseiras: IBGE, POF, Tabela de Medidas Referidas (médias, aproximadas), via github.com/brolesi/taco. Nem todo alimento tem.
- Na TACO o carboidrato inclui fibra; na TBCA é o disponível, sem fibra.

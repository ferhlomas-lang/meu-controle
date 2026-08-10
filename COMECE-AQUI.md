# Guia de execução — FinControl

**Para quem não programa.** Siga na ordem, sem pular etapas.
Tempo total: cerca de 1 hora. Custo esperado: **R$ 0,00**.

Cada comando aparece numa caixa cinza. Você copia, cola no Prompt de Comando,
aperta **Enter** e espera terminar antes de ir para o próximo.

---

## Índice

- [O que já foi feito](#o-que-já-foi-feito)
- [O que falta e por quê](#o-que-falta-e-por-quê)
- [PARTE 1 — Preparar o computador](#parte-1--preparar-o-computador)
- [PARTE 2 — Revogar a chave antiga](#parte-2--revogar-a-chave-antiga)
- [PARTE 3 — Ativar o plano Blaze](#parte-3--ativar-o-plano-blaze)
- [PARTE 4 — Publicar o programa da IA](#parte-4--publicar-o-programa-da-ia)
- [PARTE 5 — Publicar o site](#parte-5--publicar-o-site)
- [PARTE 6 — Conferir se deu certo](#parte-6--conferir-se-deu-certo)
- [PARTE 7 — Usar as novidades](#parte-7--usar-as-novidades)
- [Se algo der errado](#se-algo-der-errado)
- [No dia a dia](#no-dia-a-dia)

---

## O que já foi feito

Está tudo pronto no código, testado e salvo no histórico do Git:

| Item | Situação |
|---|---|
| Botão de excluir todos os dados, com dupla confirmação | ✅ pronto |
| Importação de lançamentos por planilha | ✅ pronto |
| Planilha modelo para o usuário preencher | ✅ pronto |
| Exportação alinhada ao modelo (exporta, edita, reimporta) | ✅ pronto |
| Chave da IA retirada do código | ✅ pronto |
| Programa intermediário que protege a chave | ✅ pronto, falta publicar |
| Histórico do projeto (Git) | ✅ pronto |
| 46 testes automáticos | ✅ passando |

## O que falta e por quê

Três coisas só você pode fazer, porque exigem a sua conta Google e o seu cartão:

1. **Apagar a chave antiga.** Ela estava escrita no código e foi publicada junto
   com o site. Mesmo eu tendo removido do código, **ela continua funcionando** até
   ser apagada no painel do Google. Quem já copiou pode usar por sua conta.
2. **Ativar o plano Blaze.** É o que permite publicar o programa intermediário.
3. **Publicar** o programa e o site.

---

# PARTE 1 — Preparar o computador

## 1.1 Abrir o Prompt de Comando na pasta certa

1. Abra o Explorador de Arquivos e entre na pasta **meu-controle**
2. Clique na **barra de endereço** no topo (onde aparece o caminho da pasta)
3. Apague o que estiver escrito, digite `cmd` e aperte **Enter**

Vai abrir uma janela preta já apontando para a pasta certa. **Deixe essa janela
aberta** — vamos usá-la em quase todos os passos.

> Se em algum momento você fechar a janela, é só repetir estes três passos.

## 1.2 Instalar as novidades do projeto

```
npm install
```

> Demora de 1 a 3 minutos. Texto passando na tela é normal.
> Avisos amarelos (`warn`) podem ser ignorados — só erros vermelhos importam.

Isso instala o **vitest**, a ferramenta que roda os testes automáticos.

## 1.3 Conferir que está tudo funcionando

```
npm test
```

Você deve ver algo assim no final:

```
Test Files  2 passed (2)
     Tests  46 passed (46)
```

✅ *Se apareceu "46 passed", o código está íntegro.*

## 1.4 Ver o app rodando na sua máquina (opcional)

```
npm run dev
```

Vai aparecer um endereço como `http://localhost:5173`. Segure **Ctrl** e clique nele.

Aqui você já consegue ver a nova aba **Configurações** e testar a importação de
planilha. A parte de IA ainda não vai funcionar — ela depende das próximas partes.

Para parar, clique na janela preta e aperte **Ctrl + C**.

---

# PARTE 2 — Revogar a chave antiga

> ⚠️ **Este é o passo mais importante do guia.** Não pule.

## 2.1 Abrir a página de chaves

1. Acesse: **https://aistudio.google.com/apikey**
2. Entre com `ferhlomas@gmail.com`

## 2.2 Apagar a chave antiga

1. Localize na lista a chave que começa com **`AQ.Ab8RN6`**
2. Clique nos três pontinhos (**⋮**) à direita dela
3. Clique em **Delete** (ou "Excluir") e confirme

✅ *Pronto. Quem copiou a chave do seu site não consegue mais usá-la.*

## 2.3 Criar uma chave nova

1. Na mesma página, clique em **Create API key**
2. Escolha o projeto **meu-fincontrol**
3. Clique em **Copy** para copiar a chave que apareceu

⚠️ **Cole essa chave no Bloco de Notas por enquanto.** Você vai usá-la no passo 4.4,
e depois pode apagar do Bloco de Notas.

⚠️ **Não coloque essa chave em nenhum arquivo do projeto.** Ela vai direto para o cofre.

---

# PARTE 3 — Ativar o plano Blaze

> **Por que preciso disso?** O plano gratuito não deixa publicar o programa
> intermediário. O Blaze é pré-pago, mas mantém uma cota gratuita generosa:
> os primeiros 2 milhões de acessos por mês não custam nada. Para uso pessoal
> ou início de negócio, **a fatura fica em zero**. Ainda assim, no passo 3.3
> vamos criar um alarme.

## 3.1 Abrir o Firebase

1. Acesse: **https://console.firebase.google.com**
2. Clique no projeto **meu-fincontrol**

## 3.2 Mudar o plano

1. No canto **inferior esquerdo**, procure onde diz **Spark** ou **Fazer upgrade**
2. Clique em **Upgrade**
3. Escolha **Blaze — Pagamento por utilização**
4. Cadastre o cartão de crédito
5. Se aparecer a opção de definir um orçamento, coloque um valor baixo, como **R$ 20**

## 3.3 Criar o alerta de cobrança

Isso faz o Google te avisar por e-mail se o gasto começar a subir.

1. Acesse: **https://console.cloud.google.com/billing**
2. Selecione a conta de faturamento
3. No menu à esquerda, clique em **Orçamentos e alertas**
4. Clique em **Criar orçamento**
5. Preencha:
   - **Nome:** `Alerta FinControl`
   - **Valor:** `20`
   - **Alertas:** deixe marcado 50%, 90% e 100%
6. Clique em **Concluir**

✅ *Agora, se o gasto passar de R$ 10, chega um e-mail. Sem surpresas.*

---

# PARTE 4 — Publicar o programa da IA

Volte para a janela preta (Prompt de Comando), na pasta **meu-controle**.

## 4.1 Instalar a ferramenta do Firebase

```
npm install -g firebase-tools
```

> Demora de 1 a 3 minutos.

## 4.2 Entrar na sua conta

```
firebase login
```

Vai abrir o navegador. Escolha `ferhlomas@gmail.com` e autorize.

## 4.3 Conectar a pasta ao projeto

```
firebase use meu-fincontrol
```

## 4.4 Guardar a chave no cofre

```
firebase functions:secrets:set GEMINI_API_KEY
```

Vai aparecer: `Enter a value for GEMINI_API_KEY:`

**Cole a chave nova** que você guardou no passo 2.3 e aperte **Enter**.

> ⚠️ Ao colar, **não vai aparecer nada na tela** — nem pontinhos. É proposital,
> é assim que o terminal trata senhas. Cole e aperte Enter mesmo "sem ver nada".

## 4.5 Instalar o que o programa precisa

Três comandos, um de cada vez:

```
cd functions
```
```
npm install
```
```
cd ..
```

> O primeiro entra na pasta, o segundo baixa o necessário, o terceiro volta.
> Faça exatamente nessa ordem.

## 4.6 Publicar

```
firebase deploy --only functions,firestore:rules
```

> Demora de 2 a 5 minutos na primeira vez.
> Se o Google pedir para **ativar APIs** (Cloud Build, Artifact Registry,
> Secret Manager), responda **Yes** / **Sim**.

No final você deve ver:

```
✔  Deploy complete!
```

---

# PARTE 5 — Publicar o site

## 5.1 Conferir o arquivo de configuração

Na pasta **meu-controle** deve existir um arquivo chamado **`.env`**
(só isso mesmo: um ponto seguido de "env", sem nada antes).

Abra ele com o Bloco de Notas. O conteúdo tem que ser exatamente:

```
VITE_AI_MODE=proxy
VITE_GEMINI_API_KEY=
```

> A segunda linha fica **vazia de propósito**. No modo `proxy` a chave vem do cofre.

**Se o arquivo `.env` não existir:** copie o arquivo `.env.example` que está na
mesma pasta, cole na mesma pasta e renomeie a cópia para `.env`.

> Se o Windows não deixar renomear para um nome começando com ponto, digite
> `.env.` (com ponto também no final) que ele ajusta sozinho.

## 5.2 Gerar a nova versão do site

```
npm run build
```

## 5.3 Publicar

```
firebase deploy --only hosting
```

No final, aparece o endereço do seu site. Guarde ele.

---

# PARTE 6 — Conferir se deu certo

Abra o site publicado e faça login. Teste três coisas:

### ✅ Teste 1 — A IA está funcionando pelo caminho seguro

1. Vá na aba **Lançamentos**
2. No campo de preenchimento inteligente (ícone ✨), digite `mercado 150 reais`
3. Clique no botão

Se o formulário preencher sozinho, a IA está funcionando **sem expor a chave**.

### ✅ Teste 2 — A chave não está mais no site

1. Com o site aberto, aperte **Ctrl + U** (mostra o código da página)
2. Aperte **Ctrl + F** e procure por `AQ.Ab8RN6`

Se **não encontrar nada**, perfeito — a chave saiu do site.

### ✅ Teste 3 — A importação funciona

1. Vá na aba **Configurações**
2. Clique em **Importar planilha** → **Baixar modelo**
3. Abra o arquivo baixado no Excel, confira que os exemplos estão lá
4. Salve e envie de volta em **Escolher arquivo**
5. A tela de revisão deve mostrar as 3 linhas de exemplo prontas para importar

Pode cancelar sem importar — o teste é só ver a tela aparecer.

---

# PARTE 7 — Usar as novidades

## 7.1 Importar lançamentos por planilha

Serve para quando você tem muita coisa antiga para cadastrar e lançar um a um
seria demorado.

1. Aba **Configurações** → **Importar planilha**
2. **Baixar modelo** — vem com exemplos, suas categorias e seus cartões
3. Abrir no Excel, **apagar as linhas de exemplo** e colocar os seus dados
4. Salvar com **Arquivo → Salvar como → CSV**
5. Voltar no app e clicar em **Escolher arquivo**
6. Conferir na tela de revisão e clicar em **Importar**

### Como preencher cada coluna

| Coluna | O que colocar | Exemplo |
|---|---|---|
| **Data** | dia/mês/ano | `25/12/2026` |
| **Descrição** | texto livre | `Farmácia São João` |
| **Categoria** | uma das categorias do app | `Saúde` |
| **Tipo** | entrada, saida, investimento ou resgate | `saida` |
| **Pagamento** | Dinheiro ou Cartão | `Cartão` |
| **Cartão** | só quando o pagamento for Cartão | `Nubank` |
| **Valor** | sempre positivo, vírgula nos centavos | `1234,56` |

> **Não precisa informar o mês da fatura.** O app calcula sozinho, a partir da
> data da compra e do dia de fechamento do cartão.

### O que o app corrige sozinho

- Categoria sem acento (`Alimentacao` → `Alimentação`)
- Categoria abreviada (`Transp` → `Transporte`)
- Categoria que não existe → vira `Outros`, e você é avisado
- Tipo escrito de outro jeito (`Despesa` → saída)
- Data em outros formatos (`2026-12-25` também funciona)

### O que o app avisa antes de gravar

- **Linhas com problema** (sem data, sem valor, cartão inexistente) aparecem em
  vermelho e **não podem** ser importadas — as outras seguem normalmente
- **Lançamentos repetidos** aparecem em amarelo e já vêm **desmarcados**

**Nada é gravado antes de você clicar em Importar.** Na tela de revisão dá para
desmarcar linhas e corrigir categoria e cartão direto ali.

## 7.2 Editar vários lançamentos de uma vez

Como a exportação usa o mesmo formato da importação, dá para fazer assim:

1. **Configurações** → **Exportar planilha**
2. Abrir no Excel e corrigir o que quiser
3. **Configurações** → **Excluir todos os dados** → *Apagar apenas os lançamentos*
4. **Importar planilha** e enviar o arquivo corrigido

## 7.3 Excluir todos os dados

1. Aba **Configurações** → seção vermelha **Zona de perigo**
2. Clicar em **Excluir todos os dados**
3. Escolher o escopo:
   - **Apagar apenas os lançamentos** — mantém cartões, categorias e orçamentos
   - **Apagar TUDO** — remove tudo
4. Digitar **EXCLUIR** na caixa de confirmação
5. Confirmar

> ⚠️ **Não existe desfazer.** Exporte a planilha antes se quiser um backup.

---

# Se algo der errado

## Erros no Prompt de Comando

| Mensagem | O que fazer |
|---|---|
| `'npm' não é reconhecido` | O Node.js não está instalado. Baixe em https://nodejs.org (versão LTS) e repita a Parte 1 |
| `'firebase' não é reconhecido` | Refaça o passo 4.1 e **feche e reabra** a janela preta |
| `Error: HTTP Error: 403` | Sessão expirada. Rode `firebase login --reauth` |
| `Billing account not configured` | O plano Blaze não foi ativado. Volte à Parte 3 |
| `Error: Failed to get Firebase project` | Rode `firebase use meu-fincontrol` de novo |

## Erros no site

Aperte **F12** no navegador e clique na aba **Console** para ver a mensagem.

| Mensagem | O que significa | O que fazer |
|---|---|---|
| `O serviço de IA ainda não foi publicado` | O programa não subiu | Refaça o passo 4.6 |
| `permission-denied` | Seu e-mail não está autorizado | Confira a coleção `allowlist` no Firestore |
| `unauthenticated` | Sessão expirada | Saia e entre de novo no app |
| `resource-exhausted` | Passou de 100 usos de IA no dia | É a trava de proteção funcionando. Espere até amanhã |

Para ver o que aconteceu no servidor:

```
firebase functions:log
```

## Voltar atrás em qualquer mudança

Todo o projeto está no Git. Para ver o histórico:

```
git log --oneline
```

Para voltar o projeto ao estado original (antes de todas as mudanças):

```
git checkout d302134
```

Para voltar ao estado mais recente:

```
git checkout master
```

---

# No dia a dia

Depois desta configuração inicial, publicar uma mudança é só isto:

```
npm run build
```
```
firebase deploy --only hosting
```

As Partes 1 a 4 **não precisam ser repetidas**.

Antes de publicar qualquer alteração no código, vale rodar:

```
npm test
```

Se aparecer "46 passed", nada foi quebrado.

---

## Onde estão as coisas

| Arquivo | Para que serve |
|---|---|
| `COMECE-AQUI.md` | Este guia |
| `SEGURANCA.md` | Explicação técnica do problema da chave e da solução |
| `functions/README.md` | Detalhes do programa intermediário |
| `.env` | Sua configuração local (**nunca compartilhe**) |
| `src/utils/csv.js` | Leitura das planilhas |
| `src/utils/importer.js` | Validação das linhas importadas |
| `src/components/ImportModal.jsx` | Tela de importação |
| `src/components/SettingsView.jsx` | Aba Configurações |

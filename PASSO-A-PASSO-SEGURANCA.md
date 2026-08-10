# Passo a passo: proteger a chave da IA

**Para quem não programa.** Siga na ordem, sem pular etapas.
Tempo estimado: 40 a 60 minutos. Custo esperado: **R$ 0,00**.

---

## Antes de começar: o que estamos resolvendo

A "chave da API" é como uma senha que autoriza o seu aplicativo a usar a inteligência
artificial do Google. Ela estava escrita dentro do código do site.

O problema: tudo que está no código do site é enviado para o navegador de quem acessa.
Ou seja, **qualquer pessoa que abrisse o seu site conseguia copiar essa senha** e usar
a IA por sua conta — e você pagaria por isso.

A solução: tirar a senha do site e guardá-la num cofre no servidor do Google. Quando o
app precisa da IA, ele pede a um programinha intermediário (a "Cloud Function"), que
tem acesso ao cofre e devolve só a resposta. A senha nunca sai do servidor.

Eu já preparei todo o código. **O que falta são as configurações que só você pode fazer**,
porque exigem acesso à sua conta Google.

---

## O que você vai precisar

- Uma conta Google (a mesma do Firebase: `ferhlomas@gmail.com`)
- Um cartão de crédito (para ativar o plano Blaze — **não será cobrado** dentro da cota gratuita)
- O aplicativo "Prompt de Comando" do Windows (já vem instalado)

---

# PARTE 1 — Revogar a chave antiga

> **Por que primeiro?** A chave antiga já foi publicada junto com o site. Mesmo eu
> tendo removido do código, ela continua válida e funcionando. Enquanto não for
> apagada, quem já tiver copiado pode continuar usando.

### Passo 1.1 — Abrir a página de chaves

1. Abra o navegador
2. Acesse: **https://aistudio.google.com/apikey**
3. Faça login com `ferhlomas@gmail.com`

### Passo 1.2 — Apagar a chave antiga

1. Você verá uma lista de chaves
2. Localize a chave que começa com **`AQ.Ab8RN6`**
3. Clique nos três pontinhos (⋮) à direita dela
4. Clique em **Delete** (ou "Excluir")
5. Confirme

✅ *Pronto. A chave vazada agora não serve mais para ninguém.*

### Passo 1.3 — Criar uma chave nova

1. Na mesma página, clique em **Create API key** ("Criar chave de API")
2. Escolha o projeto **meu-fincontrol**
3. A chave nova aparecerá na tela
4. Clique em **Copy** para copiá-la

⚠️ **Guarde essa chave num lugar seguro por enquanto** (o Bloco de Notas serve, mas
apague depois). Você vai colar ela no Passo 3.4.

⚠️ **Não coloque essa chave em nenhum arquivo do projeto.** Ela vai direto para o cofre.

---

# PARTE 2 — Ativar o plano Blaze

> **Por que preciso disso?** O plano gratuito do Firebase (Spark) não permite publicar
> Cloud Functions. O Blaze é pré-pago, mas mantém a mesma cota gratuita: os primeiros
> 2 milhões de acessos por mês são gratuitos. Para uso pessoal ou um começo de negócio,
> **a fatura fica em zero**. Ainda assim, no Passo 2.3 vamos criar um alarme.

### Passo 2.1 — Abrir o Firebase

1. Acesse: **https://console.firebase.google.com**
2. Clique no projeto **meu-fincontrol**

### Passo 2.2 — Mudar o plano

1. No canto inferior esquerdo, procure onde diz **"Spark"** ou **"Faça upgrade"**
2. Clique em **Upgrade** / **Fazer upgrade**
3. Escolha **Blaze — Pagamento por utilização**
4. Cadastre o cartão de crédito quando for pedido
5. Quando aparecer a opção de **definir um orçamento** (budget), coloque um valor baixo,
   como **R$ 20,00** — é uma rede de proteção

### Passo 2.3 — Criar um alerta de cobrança (importante!)

Isso avisa você por e-mail se algo sair do esperado.

1. Acesse: **https://console.cloud.google.com/billing**
2. Selecione a conta de faturamento do projeto
3. No menu à esquerda, clique em **Orçamentos e alertas** (Budgets & alerts)
4. Clique em **Criar orçamento**
5. Preencha:
   - **Nome:** `Alerta FinControl`
   - **Valor do orçamento:** `20` (reais)
   - **Alertas:** deixe marcado 50%, 90% e 100%
6. Clique em **Concluir**

✅ *Agora, se o gasto passar de R$ 10, você recebe um e-mail. Sem surpresas.*

---

# PARTE 3 — Publicar a Cloud Function

Aqui vamos usar o Prompt de Comando. **Não se preocupe**: é só copiar e colar os
comandos, um de cada vez, apertando Enter depois de cada um.

### Passo 3.1 — Abrir o Prompt de Comando na pasta certa

1. Abra a pasta `meu-controle` no Windows Explorer
2. Clique na **barra de endereço** (onde aparece o caminho da pasta)
3. Apague o que está escrito, digite `cmd` e aperte **Enter**
4. Vai abrir uma janela preta já apontando para a pasta certa

### Passo 3.2 — Instalar a ferramenta do Firebase

Cole este comando e aperte Enter:

```
npm install -g firebase-tools
```

> Demora 1 a 3 minutos. Vai aparecer bastante texto passando — é normal.
> Se aparecerem avisos amarelos (`warn`), pode ignorar. Só erros vermelhos importam.

### Passo 3.3 — Entrar na sua conta

```
firebase login
```

Vai abrir o navegador pedindo para você entrar com a conta Google.
Escolha `ferhlomas@gmail.com` e autorize.

Depois, conecte a pasta ao projeto:

```
firebase use meu-fincontrol
```

### Passo 3.4 — Guardar a chave no cofre

```
firebase functions:secrets:set GEMINI_API_KEY
```

Vai aparecer `Enter a value for GEMINI_API_KEY:`

**Cole a chave nova** que você copiou no Passo 1.3 e aperte Enter.

> ⚠️ Ao colar, **não vai aparecer nada na tela** — nem pontinhos. Isso é proposital,
> é assim que se digita senha no terminal. Cole e aperte Enter mesmo "sem ver nada".

✅ *A chave agora está no cofre do Google, criptografada.*

### Passo 3.5 — Instalar as dependências da função

```
cd functions
```
```
npm install
```
```
cd ..
```

> O `cd functions` entra na pasta, o `npm install` baixa o necessário, e o `cd ..`
> volta para a pasta principal. Faça na ordem.

### Passo 3.6 — Publicar

```
firebase deploy --only functions,firestore:rules
```

> Demora de 2 a 5 minutos na primeira vez. Se o Google pedir para **ativar APIs**
> (Cloud Build, Artifact Registry, Secret Manager), responda **Yes** / **Sim**.

Quando terminar, você verá algo como:

```
✔  Deploy complete!
```

✅ *Sua função está no ar.*

---

# PARTE 4 — Apontar o app para a função

### Passo 4.1 — Criar o arquivo `.env`

1. Na pasta `meu-controle`, localize o arquivo **`.env.example`**
2. Copie e cole ele na mesma pasta (vai virar `.env.example - Cópia`)
3. Renomeie a cópia para exatamente: **`.env`**
   - Sim, o nome começa com ponto e não tem nada antes
   - Se o Windows reclamar, renomeie para `.env.` (com ponto no fim) que ele ajusta
4. Abra o `.env` com o Bloco de Notas e confirme que está assim:

```
VITE_AI_MODE=proxy
VITE_GEMINI_API_KEY=
```

> A segunda linha fica **vazia mesmo**. No modo `proxy` a chave vem do cofre, não daqui.

### Passo 4.2 — Gerar a nova versão do site

No Prompt de Comando, na pasta `meu-controle`:

```
npm run build
```

### Passo 4.3 — Publicar o site

```
firebase deploy --only hosting
```

---

# PARTE 5 — Conferir se deu certo

1. Abra o seu site publicado
2. Faça login
3. Vá em **Lançamentos** e use o campo de preenchimento inteligente (o ícone ✨).
   Digite algo como `mercado 150 reais` e clique no botão
4. Se preencher o formulário sozinho, **está funcionando pelo caminho seguro** ✅

### Se der erro

Aperte **F12** no navegador e clique na aba **Console** para ver a mensagem.

| Mensagem | O que significa | O que fazer |
|---|---|---|
| `O serviço de IA ainda não foi publicado` | A função não subiu | Refaça o Passo 3.6 |
| `permission-denied` | Seu e-mail não está na allowlist | Confira a coleção `allowlist` no Firestore |
| `unauthenticated` | Sessão expirada | Saia e entre de novo no app |
| `resource-exhausted` | Passou de 100 usos no dia | Normal, é a trava de proteção. Espera até amanhã |

Para ver o que aconteceu no servidor:

```
firebase functions:log
```

---

# O que ficou protegido

| Antes | Depois |
|---|---|
| Chave visível para qualquer visitante | Chave no cofre do Google, nunca sai do servidor |
| Qualquer um podia usar sua cota | Só usuários logados e na allowlist |
| Uso ilimitado | Máximo de 100 chamadas por pessoa, por dia |
| Sem aviso de gasto | Alerta por e-mail a partir de R$ 10 |
| Sem histórico do código | Git instalado, tudo reversível |

---

# Perguntas comuns

**Vou ser cobrado?**
Dentro da cota gratuita, não. O Blaze só cobra o que passar de 2 milhões de acessos por
mês na função. Um app pessoal usa algumas centenas. O alerta do Passo 2.3 avisa você
muito antes de qualquer valor relevante.

**E a chave que aparece em `src/firebase.js`?**
Essa pode ficar. A chave do Firebase é pública por natureza — ela só diz *qual* é o
projeto, não dá acesso a nada. Quem protege seus dados são as regras do Firestore,
que já estão corretas.

**Preciso repetir isso toda vez que mudar o app?**
Não. As Partes 1, 2 e 3.1–3.5 são feitas uma única vez. Para publicar mudanças futuras,
só `npm run build` e `firebase deploy --only hosting`.

**Posso testar sem publicar a função?**
Pode. No `.env`, troque para `VITE_AI_MODE=direct` e preencha `VITE_GEMINI_API_KEY`
com a chave. Mas **volte para `proxy` antes de publicar** — no modo `direct` a chave
fica exposta de novo.

# Infraestrutura — actual-financas

Actual Budget rodando numa VM `e2-micro` do GCP (free tier), com login Google, TLS pelo Caddy e backup do SQLite em GCS.

```text
Internet → Caddy (TLS :443) → Actual (:5006) → SQLite (/opt/actual/data)
                                             ↘ backup diário → GCS
```

Tudo é container Docker numa única VM. Custo alvo: **R$ 0/mês**.

## Princípios desta esteira

| Princípio                         | Como se manifesta                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **Nenhuma chave JSON**            | O CI autentica por Workload Identity Federation. Não existe SA key no repo nem nos secrets do GitHub.            |
| **State remoto e versionado**     | Bucket GCS criado pelo `bootstrap/`, com versionamento e `prevent_destroy`.                                      |
| **Plan no PR, apply no merge**    | O `terraform plan` vira comentário no PR. Sua aprovação do PR é a aprovação do apply.                            |
| **Tag imutável**                  | O deploy publica `sha-<commit>`, nunca `latest`. É o que torna rollback possível.                                |
| **Deploy verifica antes de sair** | Espera o healthcheck do container e faz smoke test pela URL pública; se falhar, volta sozinho à versão anterior. |
| **SSH não é público**             | Porta 22 aberta só para a faixa do IAP, com OS Login. Acesso é governado por IAM.                                |

## Arquivos

| Arquivo                    | O que é                                                             |
| -------------------------- | ------------------------------------------------------------------- |
| `bootstrap/`               | Cria o bucket do state. State local, aplicado uma vez, à mão.       |
| `backend.tf`               | Backend GCS do Terraform principal                                  |
| `versions.tf`              | Versão do Terraform, do provider, e o provider (via ADC)            |
| `variables.tf`             | Variáveis                                                           |
| `terraform.tfvars`         | Valores deste projeto (versionado — não guarda segredo)             |
| `main.tf`                  | Rede, sub-rede, IP estático, instância                              |
| `firewall.tf`              | Regras de firewall (HTTP, HTTPS, SSH via IAP, deny explícito)       |
| `iam.tf`                   | WIF + service accounts (`tf-deployer`, `app-deployer`, `actual-vm`) |
| `storage.tf`               | Bucket de backup, com retenção                                      |
| `budget.tf`                | Alerta de orçamento (opcional)                                      |
| `outputs.tf`               | Saídas, incluindo os valores dos secrets do GitHub                  |
| `.terraform.lock.hcl`      | Trava a versão do provider — **versionado de propósito**            |
| `startup.sh`               | Bootstrap da VM (instala Docker)                                    |
| `deploy.sh`                | Sobe uma tag na VM, com rollback. Roda na VM.                       |
| `docker-compose.prod.yml`  | Composição de produção                                              |
| `Caddyfile`                | Proxy reverso e TLS                                                 |
| `generate-env.sh`          | Gera o `.env` a partir do Secret Manager                            |
| `backup.sh` / `restore.sh` | Backup e restauração do SQLite no GCS                               |

---

## Instalação do zero

Você só faz isto uma vez. Depois, tudo passa pelo CI.

### 1. Autenticar como humano

O primeiro apply cria as próprias identidades que o CI vai usar depois — clássico ovo e galinha. Por isso ele roda com a sua credencial:

```bash
gcloud auth login
gcloud auth application-default login
gcloud config set project actual-financas
```

### 2. Criar o bucket do state

```bash
cd infra/bootstrap
terraform init
terraform apply
```

Se você mudar `state_bucket_name`, atualize também o `bucket` em `infra/backend.tf` — o backend não aceita variável.

### 3. Aplicar a infraestrutura

```bash
cd infra
terraform init
terraform apply
```

Isso cria a VM, a rede, o firewall, o bucket de backup, o pool do WIF e as três service accounts.

### 4. Configurar os secrets do GitHub

O Terraform devolve exatamente os valores necessários:

```bash
terraform output -raw github_secret_gcp_workload_identity_provider
terraform output -raw github_secret_gcp_tf_deployer_sa
terraform output -raw github_secret_gcp_app_deployer_sa
```

Cadastre em **Settings → Secrets and variables → Actions**:

| Secret                           | Valor           |
| -------------------------------- | --------------- |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | primeiro output |
| `GCP_TF_DEPLOYER_SA`             | segundo output  |
| `GCP_APP_DEPLOYER_SA`            | terceiro output |

Nenhum deles é credencial: são nome de recurso e e-mail de service account. A credencial é emitida na hora, dura minutos, e só funciona para workflows deste repositório (garantido pelo `attribute_condition` em `iam.tf`).

**Apague o secret `GCP_SA_KEY`** — ele era uma chave JSON de longa duração e não é mais usado. Depois, revogue a chave no IAM.

### 5. Popular os secrets de runtime

```bash
printf %s "SEU_VALOR" | gcloud secrets create ACTUAL_OPENID_CLIENT_ID     --data-file=- --replication-policy=automatic
printf %s "SEU_VALOR" | gcloud secrets create ACTUAL_OPENID_CLIENT_SECRET --data-file=- --replication-policy=automatic
printf %s "SEU_VALOR" | gcloud secrets create AI_STUDIO_API_KEY           --data-file=- --replication-policy=automatic
```

Use `printf` e não `echo`: o `echo` acrescenta `\n` ao valor, e um client secret com quebra de linha no fim falha de um jeito difícil de diagnosticar.

> **`AI_STUDIO_API_KEY` sozinha não liga nada.** A classificação por IA está
> desligada por padrão desde `specs/001-desligar-padrao-enriquecimento/`. Para
> ligar, é preciso também definir `ACTUAL_AI_CLASSIFICATION_ENABLED=true` no
> ambiente do container. Enquanto isso não for feito, o servidor recusa qualquer
> pedido de classificação e o botão não aparece na importação.
>
> Ela está desligada porque é anterior à constituição do projeto e viola os
> princípios III (determinístico antes de IA), IV (provider plugável) e VII
> (teste). A feature `003` do backlog vai reconstruí-la — o código atual foi
> mantido justamente para ser o ponto de partida dela.

Para rotacionar: `gcloud secrets versions add NOME --data-file=-`. O `generate-env.sh` sempre lê a versão `latest`, então basta um deploy para valer.

### 6. DNS e OAuth

1. Aponte `actual-financas.fglivraria.com` para o `external_ip` do output.
2. No [console de credenciais](https://console.cloud.google.com/apis/credentials?project=actual-financas), crie um OAuth Client ID do tipo **Web application** com redirect URI `https://actual-financas.fglivraria.com/openid/callback`.
3. Adicione você e a Julia como usuários de teste na tela de consentimento.

### 7. Cron de backup na VM

```bash
gcloud compute ssh actual-financas --zone=us-east1-b --tunnel-through-iap
sudo crontab -e
# 0 3 * * * /opt/actual/backup.sh >> /var/log/actual-backup.log 2>&1
```

---

## Operação no dia a dia

### Mudar a infraestrutura

Edite os `.tf`, abra um PR. O workflow **Terraform** roda `fmt`, `validate` e `plan`, e **comenta o plan no PR**. Leia o plan; se estiver certo, faça o merge — o apply roda sozinho.

Nunca rode `terraform apply` na sua máquina para mudança normal: isso cria divergência entre o state e o que está no git. Aplicação manual é só para emergência (break-glass), e o próximo PR deve mostrar `No changes`.

### Publicar a aplicação

Merge em `master` com mudança em `packages/**` dispara build e deploy. O deploy:

1. publica a imagem como `sha-<commit>`;
2. envia os arquivos de `infra/` para a VM;
3. regenera o `.env` a partir do Secret Manager;
4. sobe a nova tag e **espera o container ficar `healthy`**;
5. faz smoke test na URL pública;
6. **se algo falhar, volta sozinho para a tag anterior.**

### Rollback manual

**Actions → Deploy to GCE → Run workflow**, e informe em `image_tag` a tag desejada (`sha-<commit>`). O build é pulado e a VM volta para aquela imagem exata.

Direto na VM, se preferir:

```bash
gcloud compute ssh actual-financas --zone=us-east1-b --tunnel-through-iap
sudo /opt/actual/deploy.sh sha-abc1234
```

### Logs

```bash
docker logs actual-budget --tail 100 -f
docker logs caddy --tail 100 -f
```

Os containers `actual-budget` e `caddy` também enviam stdout/stderr ao **Cloud
Logging** pelo driver `gcplogs` do Docker (configurado no
`docker-compose.prod.yml`). Sem agente extra — o Ops Agent não cabe na `e2-micro`.
A autorização vem da SA da VM (`roles/logging.logWriter`).

```bash
# erros dos containers nas últimas 24h
gcloud logging read 'resource.type="gce_instance" AND severity>=ERROR' \
  --project=actual-financas --freshness=1d --limit=50

# só o servidor Actual
gcloud logging read 'logName="projects/actual-financas/logs/gcplogs-docker-driver" AND jsonPayload.container.name="/actual-budget"' \
  --project=actual-financas --freshness=1d
```

- O log entra com `severity` ERROR para stderr e INFO para stdout; o Actual
  escreve texto simples, então filtre também por `jsonPayload.message`.
- O access log do Caddy vai para arquivo (`/data/access.log`), **não** para o
  Cloud Logging: tem IP e caminho de requisição (princípio VIII).
- `mode: non-blocking` com buffer de 4 MB: se o Cloud Logging falhar, o container
  segue servindo e descarta o excedente. `docker logs` continua funcionando por
  cache local de até 20 MB por container.
- O driver só vale para container **criado** depois da mudança; o próximo
  `deploy.sh` roda `compose up -d`, que recria `actual` e `caddy` (a config deles
  mudou). Isso causa uns segundos de indisponibilidade do Caddy.
- Retenção padrão do bucket `_Default`: 30 dias, dentro da cota gratuita (50 GiB/mês).

### Backup e restauração

```bash
sudo /opt/actual/backup.sh              # backup manual
sudo /opt/actual/restore.sh             # lista os disponíveis
sudo /opt/actual/restore.sh backup-20260809_030000
```

O bucket tem versionamento e `prevent_destroy`: `terraform destroy` não leva os backups junto.

---

## Serviço remoto do assistente financeiro (Cloud Run)

MCP por HTTP + OAuth (login Google) para usar o assistente do celular e de qualquer provedor de IA compatível. Roda em Cloud Run com escala a zero, **fora da VM**; é descrito em `mcp-remoto.tf` e implantado por `.github/workflows/deploy-mcp.yml`. Especificação, contratos e a primeira implantação: `specs/010-acesso-remoto-mcp/` (`quickstart.md`).

### Encerrar acessos (emergência)

Na máquina do Pedro, autenticado pelo `gcloud` (da raiz do repositório):

```bash
yarn workspace @actual-financas/custom acessos listar
yarn workspace @actual-financas/custom acessos encerrar "celular do Pedro"
yarn workspace @actual-financas/custom acessos encerrar-todos
yarn workspace @actual-financas/custom acessos pessoa-remover julia
yarn workspace @actual-financas/custom acessos historico --dias 7
```

Sem o Mac, por qualquer navegador ou pelo app do GCP:

| Quero…                                     | Faço…                                                                                                             | Vale em…        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------- |
| Bloquear **todo mundo**                    | Secret Manager ▸ `financas-mcp-pessoas` ▸ nova versão com `{}`                                                    | ≤ 1 min         |
| Bloquear **uma pessoa**                    | Mesma tela, nova versão sem a chave dela                                                                          | ≤ 1 min         |
| Invalidar **tudo**, até tokens já emitidos | Secret Manager ▸ `financas-mcp-segredo` ▸ nova versão (≥ 32 bytes em base64) e desativar a anterior; nova revisão | Na nova revisão |
| Desligar o serviço                         | Cloud Run ▸ `financas-mcp` ▸ remover `allUsers` do invoker                                                        | Imediato        |

## Terceiros que recebem dados

Exigência do princípio VIII da constituição: todo terceiro em uso está declarado aqui, para que o Pedro e a Julia saibam para onde os dados vão. Ao incluir um terceiro novo, declare-o neste quadro **antes** de ele receber qualquer dado.

| Terceiro                                                                                                                                    | O que recebe                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Como revogar                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Google** (login OpenID, em produção)                                                                                                      | Só identidade: quem está entrando (e-mail e perfil básico), tanto no Actual quanto no login do serviço remoto do assistente (cliente OAuth separado, escopos `openid` e `email`; o e-mail só é usado para conferir a lista de autorizadas e **não é gravado nem logado**). Nenhum dado financeiro vai ao Google.                                                                                                                                                                                                                                     | Remover o usuário de teste na tela de consentimento do OAuth, ou revogar o acesso do app na conta Google.                                                                                                                                                             |
| **Pluggy / Meu Pluggy** (agregador de Open Finance)                                                                                         | Previsto na spec 002 (sync do cartão). Enquanto durar o consentimento, transitam e ficam no agregador dados de conta, cartão, saldo, extrato e fatura. **As credenciais bancárias nunca passam por nós**: a autenticação é entre o Pedro e o banco. O consentimento vence e precisa ser renovado.                                                                                                                                                                                                                                                    | Pelo app do banco (Open Finance → consentimentos) ou pelo painel [meu.pluggy.ai](https://meu.pluggy.ai). Não depende de nós.                                                                                                                                          |
| **Anthropic / Claude e outros provedores de IA** (assistente financeiro, local e remoto)                                                    | Passa a receber, nas respostas das consultas, descrição, valor, data, categoria e payee do orçamento; e, ao escrever, o que o próprio assistente decide gravar passa por ele. Número de conta, cartão, CPF/CNPJ, senha e token são mascarados antes de chegar ao assistente. A credencial do Actual fica só no Chaveiro do Pedro (uso local) ou no Secret Manager (serviço remoto), nunca no repositório. **Cada provedor de IA conectado ao conector remoto (Claude, ChatGPT, outros) recebe essas respostas.**                                     | Encerrar o acesso (`acessos encerrar`/`encerrar-todos`, ver [Serviço remoto](#serviço-remoto-do-assistente-financeiro-cloud-run)) e remover o conector no provedor; no uso local, apagar os itens `actual-financas-mcp` do Chaveiro. O servidor da VM não é alterado. |
| **Google Cloud** (Cloud Logging, backup e state em GCS; **Cloud Run, Artifact Registry, Secret Manager e Cloud Storage do serviço remoto**) | Logs de stdout/stderr dos containers, sem o access log do Caddy. O serviço remoto roda no Cloud Run: processa as consultas e escritas em memória (cópia do orçamento em `/tmp`), guarda **só a lista de acessos** (rótulo, pessoa, datas, hashes) num objeto do Cloud Storage, e mantém no Secret Manager o token do Actual e as chaves do serviço. O log de requisições do Cloud Run (URL e IP) é **excluído**; só a auditoria sem PII é mantida. Detalhes em [Logs](#logs) e [Serviço remoto](#serviço-remoto-do-assistente-financeiro-cloud-run). | Remover o driver `gcplogs` do `docker-compose.prod.yml`; a retenção do bucket `_Default` é de 30 dias. Serviço remoto: desligar o acesso público do Cloud Run ou `terraform destroy` do `mcp-remoto.tf`.                                                              |

Detalhes e fontes:

- **Pluggy**: o escopo e a janela do consentimento são definidos no banco, não por este repositório; a data de vencimento aparece no app do banco e no Meu Pluggy. Sincronizar não é condição para usar o sistema — o lançamento manual continua funcionando (princípio VIII).
- **Claude e demais provedores de IA**: o que pode e o que não pode sair está em `specs/005-servidor-mcp-financeiro/spec.md` (RF-012 a RF-014) e, para o acesso remoto e a escrita, em `specs/010-acesso-remoto-mcp/spec.md` (RF-009, RF-012, RF-013, RF-026, RF-034). Nomes de pessoas em descrições de Pix não são mascarados: são payee, que a constituição permite (risco residual registrado no `plan.md`).
- **Gemini (AI Studio)**: **não** recebe nada hoje. A chave `AI_STUDIO_API_KEY` existe no Secret Manager, mas a classificação por IA do servidor está desligada por padrão (ver o passo 5 da instalação). Se for ligada, este quadro precisa ganhar uma linha.

---

## Custo

| Recurso                      | Free tier                  |
| ---------------------------- | -------------------------- |
| GCE `e2-micro` (us-east1)    | ✅ sempre grátis           |
| Disco `pd-standard` 30GB     | ✅ sempre grátis           |
| IP externo estático anexado  | ✅ grátis enquanto anexado |
| GCS 5GB (state + backup)     | ✅ sempre grátis           |
| Secret Manager (6 versões)   | ✅ dentro do free tier     |
| Let's Encrypt / Google OAuth | ✅ grátis                  |

Habilite o alerta de orçamento em `budget.tf` (preencha `billing_account` e `alert_email` no `terraform.tfvars`) para ser avisado se algo sair do previsto.

---

## Notas

- **Versão do Terraform**: o CI usa a versão fixada em `.github/workflows/terraform.yml` (`TF_VERSION`). Use a mesma localmente para o lock file não brigar.
- **Lock file versionado**: `.terraform.lock.hcl` está no git de propósito. Ao atualizar provider, rode `terraform init -upgrade` e commite a mudança.
- **A imagem no GHCR precisa ser pública** para a VM baixar sem autenticação. Se torná-la privada, o `deploy.sh` vai precisar de um `docker login` na VM.
- **`ignore_changes = [metadata_startup_script]`** no `main.tf`: mudar o `startup.sh` não recria a VM automaticamente — o disco tem o SQLite. Para reprovisionar de fato, é decisão manual e explícita.

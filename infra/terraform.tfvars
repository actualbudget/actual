project_id  = "actual-financas"
region      = "us-east1"
zone        = "us-east1-b"
github_repo = "pdNN/actual-financas"

state_bucket_name  = "actual-financas-tfstate"
backup_bucket_name = "actual-financas-backups"

instance_name = "actual-financas"
machine_type  = "e2-micro"
disk_size_gb  = 30

app_hostname = "actual-financas.fglivraria.com"

# Alerta de orçamento — desligado até preencher os dois campos.
# Ver o comentário no topo de budget.tf sobre o papel necessário.
# billing_account   = "000000-000000-000000"
# alert_email       = "pedrolucho02@gmail.com"
# budget_amount_brl = 20

# Serviço remoto do assistente financeiro (spec 010). O client id do Google não é segredo.
# `mcp_servico_ativo` só pode ir a true com os 5 secrets `financas-mcp-*` já populados e a
# imagem publicada; antes disso o Cloud Run não consegue subir (ver quickstart da 010).
mcp_google_client_id = "949414548290-6dpaemvrjgpqqop1sadmnq3tnap2in0c.apps.googleusercontent.com"
mcp_servico_ativo    = true

# Orçamento com criptografia de ponta a ponta: só vira true depois de aplicar (cria o secret
# `financas-mcp-actual-budget-password`) e de adicionar a senha como versão dele. Ver quickstart.md.
# (Feito: o secret já tem versão.)
mcp_orcamento_criptografado = true

# Domínio próprio mapeado ao Cloud Run; é o `iss` do OAuth (aparelhos já conectados precisam reautorizar).
mcp_dominio = "mcp.actual-financas.fglivraria.com"

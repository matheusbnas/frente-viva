# Publicar num VPS da Hostinger

O jogo inteiro (páginas, contas, banco e online) é um programa só. No VPS rodam dois contêineres: o jogo e o Caddy, que cria e renova o certificado HTTPS sozinho. O banco é SQLite, num arquivo dentro do volume `dados`. Não precisa de Postgres.

Os comandos valem para Ubuntu ou Debian, conectado como `root`. Se usar outro usuário, ponha `sudo` na frente.

## 1. Escolher o endereço

O HTTPS é obrigatório: sem ele o login não funciona.

- **Com domínio:** no painel de DNS, crie um registro `A` com o nome `jogo` (vira `jogo.seudominio.com`) apontando para o IP do VPS. Se já existir um registro `AAAA` com esse nome apontando para outro lugar, apague.
- **Sem domínio:** use o nome do próprio VPS, que aparece no hPanel, parecido com `srv123456.hstgr.cloud`.

Confira se o nome responde com o IP do VPS: `ping jogo.seudominio.com`.

## 2. Entrar no VPS e ver se as portas estão livres

    ssh root@IP_DO_VPS
    ss -tlnp | grep -E ':(80|443) '

Se o segundo comando não mostrar nada, siga. **Se mostrar algo** (nginx, apache, traefik), já existe um site nesse VPS: pare aqui e veja "Se já houver outro site no VPS", no fim.

Se o firewall do hPanel estiver ligado, libere as portas 22, 80 e 443.

## 3. Instalar o Docker

    docker compose version || curl -fsSL https://get.docker.com | sh

## 4. Baixar e ligar o jogo

    git clone https://github.com/matheusbnas/frente-viva.git /opt/frente-viva
    cd /opt/frente-viva
    echo 'DOMINIO=jogo.seudominio.com' > .env
    docker compose up -d --build

## 5. Conferir

    docker compose ps
    curl https://jogo.seudominio.com/saude

O contêiner `jogo` deve aparecer como `healthy` depois de uns 30 segundos. Abra o endereço no navegador, crie duas contas (uma janela normal e uma anônima) e jogue uma partida online com o mesmo código de sala.

Se algo falhar: `docker compose logs --tail 50 jogo` e `docker compose logs --tail 50 caddy`. Erro de certificado quase sempre é o domínio que ainda não aponta para o VPS ou a porta 80 fechada.

## Atualizar o jogo

    cd /opt/frente-viva && git pull && docker compose up -d --build

Contas e ranking continuam. Quem estiver numa partida online cai, então prefira um horário vazio.

## Cópia de segurança

O jogo guarda uma cópia do banco por dia e mantém as 7 últimas, mas no mesmo disco. De vez em quando, leve para o seu computador:

    # no VPS
    cd /opt/frente-viva && docker compose cp jogo:/dados/copias /root/copias-frente-viva
    # no seu computador
    scp -r root@IP_DO_VPS:/root/copias-frente-viva .

**Nunca use `docker compose down -v`:** o `-v` apaga o banco.

## Se já houver outro site no VPS

Só um programa pode ocupar as portas 80 e 443. Ligue apenas o jogo, visível só dentro do VPS, e deixe o servidor web que já existe encaminhar para ele. Depois do passo 3:

    git clone https://github.com/matheusbnas/frente-viva.git /opt/frente-viva
    cd /opt/frente-viva
    echo 'DOMINIO=jogo.seudominio.com' > .env
    cat > compose.override.yml <<'FIM'
    services:
      jogo:
        ports: ['127.0.0.1:3000:3000']
    FIM
    docker compose up -d --build jogo

No Nginx, dentro do `server` do endereço do jogo, já com HTTPS:

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 1h;
    }

Sem as linhas `Upgrade` e `Connection`, o online 1x1 não conecta.

# Cripta sem Fim — Windows

Projeto desktop com Electron e jogo 3D integrado. Mantém os modelos existentes e as mecânicas da versão Samurai corrigido. A biblioteca Three.js e o GLTFLoader são empacotados localmente.

## Primeira publicação
1. Criar um repositório GitHub público (somente se houver autorização para distribuir o código e os modelos do jogo) e colocar **o conteúdo desta pasta**, inclusive `.github`, na branch `main`.
2. Verificar a execução de **Compilar e publicar jogo** na aba Actions. O workflow gera um instalador Windows x64 e uma Release.
3. Na aba Releases, abrir a versão mais recente e baixar o arquivo `Cripta-sem-Fim-Setup-1.0.0.exe`. Instalar uma vez.
4. Ao iniciar, o aplicativo verifica a Release mais recente do mesmo repositório. Quando há uma nova versão, baixa apenas o HTML de jogo e o manifesto de integridade. Se não houver conexão ou o download falhar, abre a última versão válida.

## Próximas alterações
Editar `game/index.html` e enviar o commit a `main`. O GitHub Actions gera e publica uma nova Release automaticamente. O usuário não precisa baixar o instalador de novo para alterações no HTML. Mudanças no próprio aplicativo Electron ou nas bibliotecas nativas exigem um instalador novo. O pacote não é assinado digitalmente.

## Desenvolvimento local
Com Node.js 22 instalado: `npm install`, `npm test`, `npm start`. Para compilar no Windows: `npm run build`. Uma build local sem `GITHUB_REPOSITORY` abre o jogo sem consultar atualizações.

## Licenciamento
Preservar os créditos e as licenças originais. O modelo Samurai possui licença CC BY-NC 4.0 conforme os créditos incorporados; verificar as licenças dos demais modelos fornecidos antes da distribuição pública. Three.js possui licença MIT (incluída no pacote).

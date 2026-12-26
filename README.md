# Cripta sem Fim — Windows
Jogo 3D de sobrevivência com Electron e Three.js. O atualizador v2 distribui cada arquivo do jogo separadamente, confere SHA-256 e só ativa a nova versão depois de verificar todos os arquivos. Arquivos idênticos são reaproveitados do instalador ou da versão anterior. Se o download falhar, abre a versão válida anterior ou a instalada.

## Fluxo de trabalho
- Desenvolver e testar na branch `develop` (ou feature branches); nunca alterar diretamente `main`.
- Abrir pull request para revisão. Somente publicar depois da aprovação do responsável.
- O workflow de desenvolvimento testa e compila o instalador DEV no Windows. Após a validação de develop, disponibiliza um instalador como artefato privado/temporário do workflow, sem publicar releases.
- O workflow de publicação roda exclusivamente em `main` e gera a release estável.

## Testar alterações sem comandos (DEV)
Na aba [Actions](https://github.com/DarkousDev/cripta-sem-fim/actions/workflows/validate-develop.yml), abra uma execução bem-sucedida de `develop` e baixe o artefato **Cripta-sem-Fim-DEV** (ZIP; entre no GitHub para baixar). Extraia e instale **Cripta-sem-Fim-DEV-Setup-1.1.1.exe** uma única vez. O atalho Cripta sem Fim DEV é independente do jogo normal.

Ao abrir o DEV, ele consulta o último push aprovado pelo workflow da branch develop. O download de arquivos do jogo é fixado no SHA daquele commit e os hashes são verificados. Apenas os arquivos novos ou modificados são baixados. Não é necessário Git, Node.js ou reinstalar para novas mudanças de conteúdo. Sem internet, abre a última versão válida. O cache e perfil ficam separados da edição estável. Nenhuma release é publicada pelo fluxo DEV.

Cada push em develop dispara os testes e a compilação. Uma mudança feita enquanto o jogo está aberto é aplicada na próxima abertura, depois que os testes/build passarem. O launcher DEV não consulta releases estáveis e a edição estável não consulta a develop. Mudanças nativas no launcher/Electron, no ícone embutido do executável e na dependência Three.js ainda exigem novo instalador; código, modelos, animações, texturas e mapas não.

## Atualização do aplicativo (estável)
Quem usa o launcher 1.0.0 precisa instalar o 1.1.0 uma única vez, quando aprovado e publicado: o launcher anterior não sabe baixar arquivos separados. As releases v2 não incluem o manifesto v1, portanto o launcher antigo mantém seu jogo anterior. Depois de instalar o v2, novas versões de conteúdo (modelos, texturas, animações, scripts e HTML) são baixadas automaticamente ao abrir o jogo. Mudanças no próprio código nativo do launcher/Electron ainda exigem novo instalador. O pacote não é assinado digitalmente.

## Ícone do aplicativo
A imagem fornecida pelo proprietário foi convertida para `build/icon.ico` (16, 24, 32, 48, 64, 128 e 256 px) e para `game/assets/branding/icon.png`. Os dois canais usam o mesmo ícone no executável e instalador, com identidade e atalhos separados. A janela usa o PNG da versão instalada ou atualizada. A edição DEV 1.1.1 exige executar o instalador uma vez sobre o DEV anterior para trocar o ícone do executável; não é necessário desinstalar nem apagar o cache.

## Salão de testes do ALS

Esta etapa isola a locomoção. A referência anterior do jogo está no commit 101df001a08034178917c9fa20115eb9873cb816 (DEV 45). Armas, itens, anéis, inimigos, baús, jarros e progressão ficam fora desta versão. A edição estável continua independente.

- WASD move. Clique para capturar o mouse e olhar em volta. As setas também giram a câmera. C troca o ombro e V alterna entre orientar pela câmera ou pela velocidade.
- Ctrl alterna caminhada e corrida. Shift ativa sprint para frente. Alt agacha, dois toques rápidos rolam.
- Espaço pula ou escala perto de uma das duas plataformas. R reinicia a posição. Esc pausa e F1 mostra os controles.
- Para conferir as duas subidas, aproxime-se da frente das plataformas de 1 m e de 2 m, mirando a borda.

### Origem e alcance

A malha AnimMan foi convertida do FBX ALS_N_Run_F fornecido para este projeto. O pacote game/assets/als.glb contém 28 sequências convertidas dos arquivos originais de Advanced Locomotion System V4, de LongmireLocomotion. As trilhas de raiz de rolamento e escalada controlam o deslocamento diretamente. Os clipes, a física e o modelo da DEV 45 não são dependências.

O controlador em game/als.js trabalha em centímetros, a 120 passos por segundo. Usa MovementModelTable.Normal, NormalMovement, NormalRotation, a gravidade do projeto e os parâmetros do personagem ALS. As velocidades em pé são 175, 375 e 650 cm/s. A câmera em game/play.js usa FOV horizontal de 90 graus e deslocamentos de ALS_PlayerCameraBehavior. A integração em Three.js aproxima o comportamento dos Blueprints. O controlador cobre piso plano e plataformas retangulares. Ragdoll articulado, IK dinâmico e o restante do grafo de animação da Unreal ainda não foram portados.

## Desenvolvimento local
Com Node.js 22: `npm install`, `npm test`, `npm start`. Para compilar no Windows: `npm run build`. Builds locais sem GITHUB_REPOSITORY ou com CRIPTA_PREVIEW=1 não consultam atualizações. Para compilar o instalador DEV separado: `npm run build:dev`. `npm run prepare-game` gera os arquivos vendor, release.json e release-assets automaticamente.

## Licenciamento
Preservar créditos e licenças dos assets. O Samurai possui licença CC BY-NC 4.0 conforme os créditos incorporados; verificar as licenças dos demais modelos antes da distribuição pública. Three.js possui licença MIT (incluída no pacote).

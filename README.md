# Cripta sem Fim — Windows
Jogo 3D de sobrevivência com Electron e Three.js. O atualizador v2 distribui cada arquivo do jogo separadamente, confere SHA-256 e só ativa a nova versão depois de verificar todos os arquivos. Arquivos idênticos são reaproveitados do instalador ou da versão anterior. Se o download falhar, abre a versão válida anterior ou a instalada.

## Fluxo de trabalho
- Desenvolver e testar na branch `develop` (ou feature branches); nunca alterar diretamente `main`.
- Abrir pull request para revisão. Somente publicar depois da aprovação do responsável.
- O workflow de desenvolvimento testa e compila o instalador DEV no Windows. Após a validação de develop, disponibiliza um instalador como artefato privado/temporário do workflow, sem publicar releases.
- O workflow de publicação roda exclusivamente em `main` e gera a release estável.

## Testar alterações sem comandos (DEV)
Na aba [Actions](https://github.com/DarkousDev/cripta-sem-fim/actions/workflows/validate-develop.yml), abra uma execução bem-sucedida de `develop` e baixe o artefato **Cripta-sem-Fim-DEV** (ZIP; entre no GitHub para baixar). Extraia e instale **Cripta-sem-Fim-DEV-Setup-1.1.0.exe** uma única vez. O atalho Cripta sem Fim DEV é independente do jogo normal.

Ao abrir o DEV, ele consulta o último push aprovado pelo workflow da branch develop. O download de arquivos do jogo é fixado no SHA daquele commit e os hashes são verificados. Apenas os arquivos novos ou modificados são baixados. Não é necessário Git, Node.js ou reinstalar para novas mudanças de conteúdo. Sem internet, abre a última versão válida. O cache e perfil ficam separados da edição estável. Nenhuma release é publicada pelo fluxo DEV.

Cada push em develop dispara os testes e a compilação. Uma mudança feita enquanto o jogo está aberto é aplicada na próxima abertura, depois que os testes/build passarem. O launcher DEV não consulta releases estáveis e a edição estável não consulta a develop. Mudanças nativas no launcher/Electron e na dependência Three.js ainda exigem novo instalador; código, modelos, animações, texturas e mapas não.

## Atualização do aplicativo (estável)
Quem usa o launcher 1.0.0 precisa instalar o 1.1.0 uma única vez, quando aprovado e publicado: o launcher anterior não sabe baixar arquivos separados. As releases v2 não incluem o manifesto v1, portanto o launcher antigo mantém seu jogo anterior. Depois de instalar o v2, novas versões de conteúdo (modelos, texturas, animações, scripts e HTML) são baixadas automaticamente ao abrir o jogo. Mudanças no próprio código nativo do launcher/Electron ainda exigem novo instalador. O pacote não é assinado digitalmente.

## Assets
```
game/
  index.html
  character.js
  terrain.js
  assets/
    characters/shinobi/
      character.json
      placeholder.js
      animations/
    enemies/
    props/
      chest.glb
      jar.glb
    textures/
  vendor/              (gerado)
```
O Samurai provisório permanece ativo até configurar um modelo em `character.json`. Para adicionar animações GLB, veja [guia](game/assets/characters/shinobi/animations/README.md). Os clips separados precisam usar o mesmo rig. Os assets são incluídos automaticamente no manifesto; nomes de arquivos devem usar letras sem acento, números, "_", "-" e "." (sem espaços). Sempre teste o modelo e seus clips antes da publicação.

## Caverna procedural
O mapa é um quadrado de 3.600 × 3.600 unidades, com seis áreas elevadas. A semente, a posição, a forma, a altura e as inclinações mudam ao começar uma partida. Todas as elevações têm rampas transitáveis e não há paredes internas. O perímetro rochoso delimita o mapa. A mesma malha de altura é usada pela física, o posicionamento de objetos e a câmera; a textura da rocha é gerada localmente. A geração pode ser testada de forma determinística em `scripts/terrain.test.cjs`.

## Desenvolvimento local
Com Node.js 22: `npm install`, `npm test`, `npm start`. Para compilar no Windows: `npm run build`. Builds locais sem GITHUB_REPOSITORY ou com CRIPTA_PREVIEW=1 não consultam atualizações. Para compilar o instalador DEV separado: `npm run build:dev`. `npm run prepare-game` gera os arquivos vendor, release.json e release-assets automaticamente.

## Licenciamento
Preservar créditos e licenças dos assets. O Samurai possui licença CC BY-NC 4.0 conforme os créditos incorporados; verificar as licenças dos demais modelos antes da distribuição pública. Three.js possui licença MIT (incluída no pacote).

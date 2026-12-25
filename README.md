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

## Assets
```
game/
  index.html
  character.js
  terrain.js
  combat.js
  assets/
    characters/shinobi/
      character.json
      placeholder.js
      model.glb
      animations/
    enemies/
    props/
      chest.glb
      jar.glb
    textures/
  vendor/              (gerado)
```
O personagem ativo é o AnimMan, fornecido pelo proprietário em Correr.fbx, convertido para GLB com o ciclo Run original e Idle provisório. Os arquivos independentes em `animations/` usam JumpWalk.fbx e os 12 FBX ALS fornecidos: impulso de caminhada/corrida conforme o pé de apoio, loops de salto/queda normal/rápida/desequilibrada e aterrissagens leves/pesadas, completas ou aditivas durante a corrida. O estado é sincronizado com velocidade vertical, altura e contato físico; a física não foi modificada. O Samurai anterior permanece como fallback se o carregamento falhar. Para trocar o personagem, ajuste `character.json`. Para adicionar animações GLB, veja [guia](game/assets/characters/shinobi/animations/README.md). Os clips separados precisam usar o mesmo rig. Os assets são incluídos automaticamente no manifesto; nomes de arquivos devem usar letras sem acento, números, "_", "-" e "." (sem espaços). Sempre teste o modelo e seus clips antes da publicação.

A aterrissagem agora flexiona os joelhos e abaixa a pelvis usando os FBX ALS_N_to_CLF e ALS_CLF_to_N fornecidos, convertidos em `animations/crouch.glb`: flexão curta/parcial para impactos leves e agachamento profundo com recuperação para quedas altas, inclusive em movimento. O contato real inicia a animação, e o controle continua responsivo; outro salto interrompe a recuperação. Os clips anteriores ficam como fallback. Não altera colisão, gravidade, força do salto, velocidade ou dano.

## Física do personagem
`game/assets/characters/shinobi/physics.json` deriva de AnimMan_PhysicsAsset.T3D fornecido pelo proprietário, convertido por `scripts/convert-physics.py`. Mantém 21 corpos e 20 articulações exportados; a raiz cinemática sem colisão e a restrição livre da pelvis são preservadas como metadados, deixando 20 corpos dinâmicos e 19 juntas no ragdoll. Ao morrer, a simulação parte da pose e velocidade atuais, respeita limites de swing/twist e colide com as plataformas, rampas, paredões e aproximações dos baús/jarros próximos. A câmera acompanha a pelvis e a derrota aparece após breve janela de queda. O solver é local (cannon-es 0.20.0, MIT), não substitui o Chaos do Unreal exatamente; consulte [detalhes de adaptação](game/physics/README.md). A física do ragdoll é independente do controle do personagem vivo; não foi introduzido dano de queda. Ao reiniciar, o estado de física é descartado e o rig animado restaurado.

## Caverna procedural
O mapa é um quadrado de 3.600 × 3.600 unidades, dividido em seis grandes setores retangulares e planos, em quatro níveis (0, 110, 220 e 330 unidades). As faixas têm recortes deslocados e dimensões variadas, com rotação ortogonal por semente. Pelo menos sete rampas de largura (220–540 unidades) e comprimento variáveis conectam os setores; acessos adicionais podem aparecer. A geração verifica a conectividade completa da malha, refazendo distribuições que formem corredores isolados. As paredes exteriores encostam no piso mesmo nos níveis elevados. O jogador pode cair das bordas, com gravidade e métricas de altura/velocidade de impacto ao aterrissar (dano de queda ainda não aplicado); subir as faces verticais continua bloqueado e inimigos utilizam as rampas. Baús e jarros são posicionados em áreas seguras, longe de bordas. O personagem vivo usa colisão circular com raio de 12 unidades, próximo da largura do corpo do AnimMan (não da extensão dos membros animados). As faces de colisão são extraídas da mesma geometria que desenha as plataformas; o movimento desliza pelas faces, e a queda resolve o contato mesmo sem comando de direção, evitando que o centro do corpo atravesse a pedra. A lateral da própria rampa não bloqueia quem já está em cima dela; braços e pernas animados não ampliam o volume de colisão. A gravidade, o salto e o dano permanecem inalterados. O minimapa indica os níveis e acessos. Testes determinísticos em `scripts/terrain.test.cjs`.

## Ataques
A katana lança meias-luas sempre no plano horizontal, na altura de lançamento; upgrades de área aumentam a geometria e o alcance de impacto. Wukong gira um bastão radial durante uma volta em torno do jogador, com dano no percurso efetivamente varrido. Cada projétil adicional acrescenta um bastão com sentido alternado e um impacto por inimigo por giro. A área aumenta o alcance, e a geometria do mapa bloqueia impactos através de rocha. Testes em `scripts/combat.test.cjs`.

## Desenvolvimento local
Com Node.js 22: `npm install`, `npm test`, `npm start`. Para compilar no Windows: `npm run build`. Builds locais sem GITHUB_REPOSITORY ou com CRIPTA_PREVIEW=1 não consultam atualizações. Para compilar o instalador DEV separado: `npm run build:dev`. `npm run prepare-game` gera os arquivos vendor, release.json e release-assets automaticamente.

## Licenciamento
Preservar créditos e licenças dos assets. O Samurai possui licença CC BY-NC 4.0 conforme os créditos incorporados; verificar as licenças dos demais modelos antes da distribuição pública. Three.js possui licença MIT (incluída no pacote).

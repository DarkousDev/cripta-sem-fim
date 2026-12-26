# Animações do personagem

O modelo atual em `../model.glb` é o AnimMan rigado, convertido de Correr.fbx fornecido pelo proprietário. O clip Run preserva o ciclo de corrida original sem deslocar a raiz; Idle_Provisorio continua temporário. Todos os novos FBX foram conferidos: 67 ossos, mesmos nomes, hierarquia e matrizes de repouso. Os três novos GLB são somente esqueleto e animações; não duplicam a malha. Ajuste vertical de pelvis apenas para evitar pés abaixo do plano local, preservando as rotações originais. JumpWalk(1).fbx é idêntico ao JumpWalk.fbx já integrado.

## Estados

| Arquivo | Clips | Ação |
| --- | --- | --- |
| `jump.glb` | JumpWalk_Air | Impulso em repouso |
| `takeoff.glb` | ALS_N_JumpWalk_LF/RF | Impulso nos primeiros passos ou deslocamento lento |
| `takeoff.glb` | ALS_N_JumpRun_LF/RF | Impulso durante corrida |
| `airborne.glb` | ALS_N_JumpLoop | Suspensão perto do ápice |
| `airborne.glb` | ALS_N_FallLoop | Descida normal ou saída de borda |
| `airborne.glb` | ALS_N_FallLoop_Fast | Descida veloz |
| `airborne.glb` | ALS_Flail | Queda longa com desequilíbrio |
| `landing.glb` | ALS_N_Land_Light / ALS_N_Land_Heavy | Contato com o solo em repouso, reação leve/pesada |
| `landing.glb` | ALS_N_Land_Light_Additive / ALS_N_Land_Heavy_Additive | Reação de impacto no tronco enquanto a corrida continua |

Os impulsos LF/RF usam a altura relativa dos pés para escolher a passada; em empate alternam. O recorte dos quatro impulsos é frames 1–30 para encaixar na subida física (~0,35 s). O JumpLoop e os três loops de queda preservam todos os frames, repetindo enquanto o estado exigir, sem reiniciar a cada atualização. A transição para a descida usa a velocidade física real, e a aterrissagem começa apenas no contato real. Não foi introduzida uma nova tecla de caminhada.

Os FBX Additive exportados contêm as poses completas de aterrissagem, e não deltas. O carregador deriva os deltas das rotações do tronco, cabeça e braços em relação ao último frame recuperado. Aplica a camada com envelope de peso por cima do ciclo Run, sem misturar os ossos das pernas e a posição da raiz. Ao iniciar outro salto, cancela a camada e retoma a transição aérea.

## Ajustes

`../character.json` define o clip, arquivo, duração (`seconds`), repetição (`loop`), camada (`additive`) e limites (`airRules`, em unidades do jogo). Caminhada em velocidade relativa abaixo de 0,72 ou primeiros 0,18 s de movimento; suspensão quando velocidade vertical chega a 15, queda abaixo de -55, queda rápida abaixo de -175, flail abaixo de -255 se ainda houver mais de 40 unidades de altura. Impacto pesado: desnível >= 60 ou velocidade de impacto >= 210. Um salto comum permanece leve. São apenas limites de animação: não alteram gravidade, altura, velocidade, controles ou HP; dano de queda continua para uma futura mecânica.

Envie arquivos FBX (para conversão) ou GLB com clips em loop ou ação única. Use o mesmo esqueleto e nomes do modelo principal, sem movimento horizontal da raiz. Rigs diferentes necessitam retargeting. Idle e Run são obrigatórios quando um modelo é configurado; os demais são opcionais. Enquanto model for null ou o carregamento falhar, usa-se o Samurai provisório.

## Escalada

Os FBX `ALS_N_Mantle_1m_LH`, `ALS_N_Mantle_1m_RH` e `ALS_N_Mantle_2m`
contêm o mesmo esqueleto de 67 ossos. Exportados por `scripts/convert-mantle.py`
como clips sem malha e sem translação da raiz. A curva de translação original,
amostrada a 30 Hz, fica em `character.json` e é consumida por `mantle.js`.
Os montages T3D referenciam os clips, não são animações independentes.

Espaço perto de uma face sólida, olhando ou movendo-se em direção a ela:
até 55 unidades (1 m no mapa), o clip de mão alterna LH/RH; de 55 a 110,
o clip de 2 m é selecionado. A altura e o deslocamento são adaptados ao
apoio real, com duração de 1,15 s ou 1,95 s. Os objetos de topo sólido
atuais são baús fechados em chão plano; jarros continuam quebráveis.
Sem uma face e um destino livres, Espaço conserva o salto normal.

## Apoio na quina e colisão da escalada

A translação do FBX é uma referência, não a autorização para atravessar a
parede. A face e o plano superior são extraídos da malha do terreno; só
há escalada quando existem faces e apoio suficientes para os membros.
O mixer é avaliado antes da movimentação. A posição da palma na pose
real determina o apoio na borda superior, com IK de dois segmentos
durante o contato. No clip alto a mão direita solta antes da esquerda.

O solver testa os vértices e as arestas dos triângulos da malha animada
contra os planos inferior e superior e a face vertical. Um triângulo
que corta a parede é detectado mesmo quando seus vértices isolados
estão fora dela. A raiz só pode avançar quando a parte do corpo que
cruza a face está acima do topo; pequenas correções de altura e um
limite de avanço evitam repulsões e saltos horizontais. O teste usa
coordenadas locais e funciona em qualquer direção, inclusive rampas
laterais inclinadas. O raio de caminhada permanece 12 unidades.

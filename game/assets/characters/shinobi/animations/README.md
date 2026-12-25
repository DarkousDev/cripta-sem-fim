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
| `landing.glb` | ALS_N_Land_Light / ALS_N_Land_Heavy | Fallback de impacto para configurações sem os clips de agachamento |
| `landing.glb` | ALS_N_Land_Light_Additive / ALS_N_Land_Heavy_Additive | Fallback aditivo durante corrida |
| `crouch.glb` | ALS_N_to_CLF / ALS_CLF_to_N | Flexão profunda e recuperação de corpo inteiro após impacto pesado |
| `crouch.glb` | ALS_N_to_CLF_Light / ALS_CLF_to_N_Light | Flexão parcial e recuperação rápida para saltos e quedas leves |

Os impulsos LF/RF usam a altura relativa dos pés para escolher a passada; em empate alternam. O recorte dos quatro impulsos é frames 1–30 para encaixar na subida física (~0,35 s). O JumpLoop e os três loops de queda preservam todos os frames, repetindo enquanto o estado exigir, sem reiniciar a cada atualização. A transição para a descida usa a velocidade física real, e a aterrissagem começa apenas no contato real. Não foi introduzida uma nova tecla de caminhada.

Os dois FBX de agachamento têm 67 ossos e poses inicial/final compatíveis, com a pelvis descendo aproximadamente 0,54 m no clip completo. A versão leve usa os primeiros 14 dos 32 frames de ALS_N_to_CLF e a recuperação inversa desse trecho para manter a continuidade. A normalização dos pés e a conversão sem malha são reproduzíveis com `scripts/convert-crouch.py`. Os quatro arquivos Stop_L/R_Down e Transition_L/R são ajustes de passada em pé, não uma flexão profunda; não foram associados a impactos. A sequência começa no contato real, usa 0,14 + 0,22 s (leve) ou 0,22 + 0,37 s (pesado), acelerada em 1,3× em movimento. Outro salto cancela a sequência imediatamente. A posição física, o movimento, os controles e HP são preservados. Por ser uma reação de corpo inteiro, pode haver breve deslocamento sobre a pose durante o impacto em movimento; não há bloqueio dos controles.

Os FBX Additive exportados contêm as poses completas de aterrissagem, e não deltas. O carregador deriva os deltas das rotações do tronco, cabeça e braços em relação ao último frame recuperado. Se os novos pares de agachamento não estiverem configurados, aplica a camada com envelope de peso por cima do ciclo Run, sem misturar os ossos das pernas e a posição da raiz. Ao iniciar outro salto, cancela a camada e retoma a transição aérea.

## Ajustes

`../character.json` define o clip, arquivo, duração (`seconds`), repetição (`loop`), camada (`additive`) e limites (`airRules`, em unidades do jogo). Caminhada em velocidade relativa abaixo de 0,72 ou primeiros 0,18 s de movimento; suspensão quando velocidade vertical chega a 15, queda abaixo de -55, queda rápida abaixo de -175, flail abaixo de -255 se ainda houver mais de 40 unidades de altura. Impacto pesado: desnível >= 60 ou velocidade de impacto >= 210. Um salto comum permanece leve. São apenas limites de animação: não alteram gravidade, altura, velocidade, controles ou HP; dano de queda continua para uma futura mecânica.

Envie arquivos FBX (para conversão) ou GLB com clips em loop ou ação única. Use o mesmo esqueleto e nomes do modelo principal, sem movimento horizontal da raiz. Rigs diferentes necessitam retargeting. Idle e Run são obrigatórios quando um modelo é configurado; os demais são opcionais. Enquanto model for null ou o carregamento falhar, usa-se o Samurai provisório.

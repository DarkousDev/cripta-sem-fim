# Animações do personagem

O modelo atual em `../model.glb` é o AnimMan rigado, convertido de `Correr.fbx` fornecido pelo proprietário. O clip `Run` preserva o ciclo de corrida original, sem movimento horizontal da raiz. `Idle_Provisorio` permanece temporária. `animations/jump.glb` contém os clips JumpWalk_Air, JumpWalk_Fall e JumpWalk_Land do arquivo JumpWalk.fbx fornecido pelo proprietário, sem duplicar a malha. O esqueleto e os nomes de ossos são idênticos ao modelo. O pulo usa os frames 1–31 durante ~0,76 s, a queda da borda usa os frames 18–31 e a aterrissagem usa os frames 31–52 durante ~0,40 s. A transição ocorre no contato real com o piso. Ajuste vertical apenas para evitar pés atravessando o piso; as rotações da animação original são preservadas. O GLB conserva as malhas, materiais e nomes de ossos do asset. O jogo controla a posição e a altura do pulo; a transição para Idle/Run ao pousar é automática.

Envie arquivos FBX (para conversão) ou GLB com clips em loop (Idle, Run) ou ação única (Jump, Fall, Land, Death). Use o mesmo esqueleto e nomes de ossos do modelo principal, sem deslocamento horizontal da raiz. O jogo controla o deslocamento e a altura do pulo.
Exemplo de configuração em ../character.json:
```json
{
  "model": "model.glb",
  "height": 1.78,
  "rotationY": 0,
  "animations": {
    "idle": "Idle",
    "run": {"file":"animations/run.glb","clip":"Run"},
    "jump": {"file":"animations/jump.glb","clip":"Jump","seconds":0.76},
    "fall": {"file":"animations/jump.glb","clip":"Fall"},
    "land": "Land",
    "death": "Death"
  }
}
```
Idle e Run são obrigatórios quando um modelo é configurado. Os demais são opcionais. Enquanto model for null, ou o carregamento falhar, usa-se o Samurai provisório. Clips de rigs diferentes necessitam retargeting antes de uso.

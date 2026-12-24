# Animações do personagem
Envie arquivos GLB com clips em loop (Idle, Run) ou ação única (Jump, Land, Death). Use o mesmo esqueleto e nomes de ossos do modelo principal, sem deslocamento horizontal da raiz. O jogo controla o deslocamento e a altura do pulo.
Exemplo de configuração em ../character.json:
```json
{
  "model": "model.glb",
  "height": 1.78,
  "rotationY": 0,
  "animations": {
    "idle": "Idle",
    "run": {"file":"animations/run.glb","clip":"Run"},
    "jump": {"file":"animations/jump.glb","clip":"Jump"},
    "land": "Land",
    "death": "Death"
  }
}
```
Idle e Run são obrigatórios quando um modelo é configurado. Os demais são opcionais. Enquanto model for null, usa-se o Samurai provisório. Clips de rigs diferentes necessitam retargeting antes de uso.

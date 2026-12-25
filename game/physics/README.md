# Ragdoll do AnimMan

Importação de `AnimMan_PhysicsAsset.T3D` em cm. O conversor `scripts/convert-physics.py` usa numpy/scipy para reconstruir os dois cascos convexos dos pés (aplica Transform da exportação), converter as coordenadas e exportar os limites/frames articulares. Os offsets do glTF confirmam (X,-Y,Z) nos ossos não-raiz e (X,Z,Y) na raiz. O JSON guarda as dimensões e os perfis fornecidos, além do SHA-256 do original. O script é necessário somente para converter novos assets, não durante o jogo.

O solver usa cannon-es em metros, 120 Hz, 28 iterações, corpos compostos (cápsula = cilindro de 12 lados e duas esferas), caixas e cascos convexos. Os pivôs são os offsets reais do asset. Os limites de swing1/swing2 formam um cone elíptico, e twist é limitado separadamente no frame de cada articulação. A raiz marcada cinemática e sem colisão não é simulada; a ligação linear livre entre raiz e pelvis não ancora o cadáver. Cada corpo recebe a pose e a velocidade existentes ao morrer. Não há simulação dinâmica no motor de locomoção enquanto vivo.

Adaptações necessárias porque o T3D não contém o solver Chaos, massas explícitas, materiais físicos ou tabela de pares de colisão:
- Massa total estimada de 75 kg, distribuída por volume dos colisores; centro de massa estimado por volume. Damping convertido para a convenção do solver (não é transferência literal do valor Chaos).
- Exclui colisão entre vizinhos a até dois elos e pares com AABB sobrepostas na pose de entrada. Drives de animação originais ficam desativados no ragdoll passivo; são mantidos como metadados. Limites angulares são aproximados pelas equações de impulso, não uma reprodução exata do Chaos.
- Malha superior do terreno extrudada em prismas convexos locais, com guarda de antitunelamento para quedas rápidas, e paredes perimetrais. Baús e jarros próximos são aproximados por caixa/cilindro usando o tamanho real do modelo. Podem existir pequenas interseções visuais entre a malha de pele e as formas.
- Impulso inicial da direção do último impacto; a física é descartada ao reiniciar. A câmera segue o corpo e o solver interrompe a simulação após repouso ou 8 s para não gastar CPU em uma partida encerrada. A lógica de HP, física do salto e colisão de movimento não mudou.

## Biblioteca local

`cannon.min.js` é o pacote MIT cannon-es 0.20.0, empacotado a partir de sua distribuição NPM ESM com esbuild 0.24.2 (IIFE global CriptaCannon, wrapper export CommonJS para testes). Licença em `CANNON-LICENSE.txt`. SHA-256 do tarball upstream: 8bb8590fb142095d506d5a5fe13b0331430d05363eff8b6e33fac83c9dd14a84. O arquivo fica em `game/physics/` para atualização de conteúdo DEV sem reinstalar o executável. Não é necessário instalar dependência no runtime.

## Testes

`npm test` inclui `scripts/physics.test.cjs`: valida asset e modelo GLB real, morte no plano, queda de 330 unidades, rampa, parede, props e retorno ao rig animado.

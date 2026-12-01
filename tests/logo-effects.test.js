const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const context = { window: {} };
vm.runInNewContext(read("public/attack-animations.js"), context, { filename: "attack-animations.js" });
const { logoEffects, resolveMoveAnimation } = context.window.AttackAnimationCatalog;

test("el ataque y la definitiva tienen su propia imagen configurable", () => {
    assert.deepEqual([...logoEffects.normal], [
        "/assets/efectos/ataque.png", "/assets/efectos/ataque.svg", "/assets/efectos/ataque.webp",
    ]);
    assert.deepEqual([...logoEffects.especial], [
        "/assets/efectos/definitiva.png", "/assets/efectos/definitiva.svg", "/assets/efectos/definitiva.webp",
    ]);
    assert.equal(logoEffects.defensa, undefined);
    assert.equal(logoEffects["carga-ki"], undefined);
});

test("sin imágenes se conserva la animación del catálogo", () => {
    assert.equal(resolveMoveAnimation("Herencia", "especial").id, "inheritance-clones");
    assert.equal(resolveMoveAnimation("Deberes", "normal").id, "homework-paper");
});

test("el controlador monta el logo y la hoja de estilos lo anima", () => {
    const effects = read("public/attack-effects.js");
    assert.match(effects, /class LogoAttackEffect/);
    assert.match(effects, /LogoAssets\.get\(state\.effect\)/);
    assert.match(effects, /dataset\.logo = ultimate \? "ultimate" : "attack"/);
    assert.match(effects, /delete this\.arena\.dataset\.logo/);
    const css = read("public/battle.css");
    for (const selector of [".battle-fx__logo--attack", ".battle-fx__logo--ultimate", ".battle-fx__logo-burst",
        "@keyframes fx-logo-attack", "@keyframes fx-logo-ultimate"]) {
        assert.ok(css.includes(selector), selector);
    }
});

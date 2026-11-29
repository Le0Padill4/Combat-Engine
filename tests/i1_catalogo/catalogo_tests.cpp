#include "i1/catalogo_juego.h"
#include <array>
#include <iostream>
#include <stdexcept>
#include <streambuf>

using namespace combat::i1;
void check(bool ok) { if (!ok) throw std::runtime_error("catalog compatibility failed"); }
std::unique_ptr<Personaje> direct(unsigned i) {
    if (i==0) return std::make_unique<Sexitar>("Sexitar");
    if (i==1) return std::make_unique<François>("François");
    if (i==2) return std::make_unique<Leo2>("Leo2");
    return std::make_unique<Leo1>("Leo1");
}
void same(const Personaje& a,const Personaje& b) {
    check(a.getHp()==b.getHp() && a.getKi()==b.getKi() && a.getDefiende()==b.getDefiende());
}
struct Sink:std::streambuf { int overflow(int c) override { return traits_type::not_eof(c); } };
int main() {
    Sink sink;auto* old=std::cout.rdbuf(&sink);
    try {
        CatalogoJuego catalog;check(catalog.registro().tamano()==4);
        check(catalog.registro().verificar_invariantes());
        const auto ids=CatalogoJuego::ids();
        auto first=catalog.crear(ids[0]);auto second=catalog.crear(ids[1]);
        auto third=catalog.crear(ids[2]);auto fourth=catalog.crear(ids[3]);
        check(dynamic_cast<Sexitar*>(first.get())!=nullptr);
        check(dynamic_cast<François*>(second.get())!=nullptr);
        check(dynamic_cast<Leo2*>(third.get())!=nullptr);
        check(dynamic_cast<Leo1*>(fourth.get())!=nullptr);
        for (unsigned i=0;i<4;++i) {
            const auto before=catalog.registro().buscar_personaje(ids[i]);
            auto a=catalog.crear(ids[i]), b=catalog.crear(ids[i]);
            check(before==perfil_desde_personaje(ids[i],*a));
            check(a->getHp()==a->getHpMax() && a->getKi()==0 && !a->getDefiende());
            a->setHp(1);a->setKi(a->getKiMax());a->setdefiende(true);
            check(b->getHp()==b->getHpMax() && b->getKi()==0 && !b->getDefiende());
            check(catalog.registro().buscar_personaje(ids[i])==before);
            for (unsigned j=0;j<4;++j) if(i!=j) {
                auto actual=catalog.crear(ids[i]), target=catalog.crear(ids[j]);
                auto expected=direct(i), other=direct(j);
                actual->atacarNormal(*target);expected->atacarNormal(*other);
                same(*actual,*expected);same(*target,*other);
                actual->setKi(actual->getKiMax());expected->setKi(expected->getKiMax());
                target->setdefiende(true);other->setdefiende(true);
                actual->atacarEspecial(*target);expected->atacarEspecial(*other);
                same(*actual,*expected);same(*target,*other);
            }
        }
        for(const auto* id:{"","ausente","Personaje-1"}) {
            bool rejected=false;try { (void)catalog.crear(id); }
            catch(const std::invalid_argument&) { rejected=true; }
            check(rejected);
        }
        std::cout.rdbuf(old);
        std::cout<<"PASS four concrete classes, 12 ordered pairs, profile snapshots and isolated state\n";
    } catch(...) { std::cout.rdbuf(old);throw; }
}

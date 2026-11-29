#include "i1/catalogo_juego.h"
#include "motor_integrado.h"
#include <iostream>
#include <stdexcept>
#include <streambuf>
#include <vector>
void check(bool ok) { if(!ok)throw std::runtime_error("derived integration mismatch"); }
struct Sink:std::streambuf { int overflow(int c) override { return traits_type::not_eof(c); } };
int main() {
    Sink sink;auto* old=std::cout.rdbuf(&sink);
    try {
        combat::i1::CatalogoJuego catalog;
        combat::integracion::MotorIntegrado<> motor(32);
        const auto ids=catalog.ids();
        for(const auto& id:ids)check(motor.registrar(*catalog.registro().buscar_personaje(id))==
                                    combat::i1::ResultadoRegistro::registrado);
        std::vector<AccionCombate> actions;
        for(unsigned i=0;i<300;++i)actions.push_back(i%7==0?AccionCombate::especial:AccionCombate::normal);
        unsigned count=0;
        for(const auto& a_id:ids)for(const auto& b_id:ids)if(a_id!=b_id) {
            auto a=catalog.crear(a_id),b=catalog.crear(b_id);
            const auto response=motor.jugar(a_id,b_id,*a,*b,++count,actions);
            check(response.estado==combat::integracion::EstadoCombate::registrado);
            const auto events=motor.ultimos(1);check(events.size()==1);
            check(events[0].resultado.id_a==a_id && events[0].resultado.id_b==b_id);
            check(events[0].resultado.id_ganador==(a->vive()?a_id:b_id));
            check(motor.buscar(a_id)==catalog.registro().buscar_personaje(a_id));
            check(motor.buscar(b_id)==catalog.registro().buscar_personaje(b_id));
            auto retry_a=catalog.crear(a_id),retry_b=catalog.crear(b_id);
            const auto before=motor.top_k(4);
            check(motor.jugar(a_id,b_id,*retry_a,*retry_b,count,actions).estado==
                  combat::integracion::EstadoCombate::clave_duplicada);
            check(retry_a->getHp()==retry_a->getHpMax() && retry_b->getHp()==retry_b->getHpMax());
            check(motor.top_k(4)==before && motor.verificar_invariantes());
        }
        for(const auto& id:ids)check(motor.estadisticas(id)->combates==6);
        check(motor.ultimos(40).size()==12);
        std::cout.rdbuf(old);
        std::cout<<"PASS 12 real derived battles, shared IDs, ranking/history and duplicate-key rejection\n";
    } catch(...) {std::cout.rdbuf(old);throw;}
}

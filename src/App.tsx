import React, { useState, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  User,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  collection,
  query,
  where,
  getDocs,
  addDoc,
  deleteDoc,
  onSnapshot,
} from "firebase/firestore";

// Importa a configuração do Firebase do seu arquivo local
import { firebaseConfig } from "./FirebaseConfig";

// Definindo as interfaces para os tipos de dados
interface Ambiente {
  id: string;
  nome: string;
}

interface Reserva {
  id: string;
  ambienteId: string;
  data: string;
  horario: string;
  turma: string;
  professor: string;
  usuarioId: string;
  usuarioNome: string;
  criadoEm: string;
}

interface RelatorioReserva extends Reserva {
  nomeAmbiente: string;
}

interface Mensagem {
  tipo: "sucesso" | "erro";
  texto: string;
}

// Ícones simples para o exemplo
const GoogleIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 11h9a7.6 7.6 0 0 0-1.7-5.1A7.6 7.6 0 0 0 12 4a8 8 0 0 0-8 8 8 8 0 0 0 8 8c2.8 0 5.1-1 6.9-2.7l-2.9-2.2c-.8.6-1.8 1-4 1-2.9 0-5.3-2.3-5.3-5.3s2.4-5.3 5.3-5.3c2.5 0 4.1 1.1 5 2.1l2-2c-1.5-1.5-3.5-2.5-5.9-2.5a8 8 0 0 0-8 8 8 8 0 0 0 8 8z" />
  </svg>
);

const CloseIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
);

// Dados de exemplo
const ambientesExemplo: Ambiente[] = [
  { id: "1", nome: "Sala 101" },
  { id: "2", nome: "Laboratório de Química" },
  { id: "3", nome: "Auditório" },
];

const turmasExemplo = ["1º A", "2º B", "3º C", "4º D"];
const professoresExemplo = ["Prof. Silva", "Profª. Ana", "Prof. Carlos"];
const horariosExemplo = ["07:30", "08:20", "09:10", "10:00", "10:50", "11:40"];

const App: React.FC = () => {
  // Configuração e autenticação do Firebase
  const [db, setDb] = useState<any>(null);
  const [auth, setAuth] = useState<any>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loadingFirebase, setLoadingFirebase] = useState(true);

  useEffect(() => {
    try {
      const app = initializeApp(firebaseConfig); // Usa a configuração importada
      const firestoreDb = getFirestore(app);
      const firebaseAuth = getAuth(app);

      setDb(firestoreDb);
      setAuth(firebaseAuth);

      const signIn = async () => {
        // Agora, ele sempre fará o login anônimo ou com Google
        await signInAnonymously(firebaseAuth);
      };
      signIn();
    } catch (error) {
      console.error("Erro ao inicializar Firebase:", error);
    } finally {
      setLoadingFirebase(false);
    }
  }, []);

  useEffect(() => {
    if (auth) {
      const unsub = onAuthStateChanged(auth, (usuario) => {
        setUserId(usuario?.uid || null);
        setUser(usuario || null);
        setLoadingUser(false);
      });
      return () => unsub();
    }
  }, [auth]);

  // Estados do componente
  const [user, setUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [ambientes, setAmbientes] = useState<Ambiente[]>([]);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [loadingReservas, setLoadingReservas] = useState(true);
  const [relatorioReservas, setRelatorioReservas] = useState<
    RelatorioReserva[]
  >([]);

  const [ambienteSelecionado, setAmbienteSelecionado] = useState<string>("");
  const [dataSelecionada, setDataSelecionada] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [turmaSelecionada, setTurmaSelecionada] = useState<string>("");
  const [professorSelecionado, setProfessorSelecionado] = useState<string>("");
  const [horariosSelecionados, setHorariosSelecionados] = useState<string[]>(
    []
  );
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [view, setView] = useState<"reserva" | "relatorio">("reserva");

  // Carrega ambientes do Firestore
  useEffect(() => {
    if (db) {
      const fetchAmbientes = async () => {
        try {
          const ambientesCollection = await getDocs(
            collection(db, "ambientes")
          );
          if (ambientesCollection.empty) {
            // Se a coleção de ambientes estiver vazia, adiciona os exemplos
            ambientesExemplo.forEach((amb) =>
              addDoc(collection(db, "ambientes"), amb)
            );
            setAmbientes(ambientesExemplo);
          } else {
            const listaAmbientes = ambientesCollection.docs.map((doc) => ({
              id: doc.id,
              ...(doc.data() as Omit<Ambiente, "id">),
            }));
            setAmbientes(listaAmbientes);
            setAmbienteSelecionado(listaAmbientes[0]?.id || "");
          }
        } catch (error) {
          console.error("Erro ao buscar ambientes:", error);
        }
      };
      fetchAmbientes();
    }
  }, [db]);

  // Monitora reservas em tempo real com onSnapshot
  useEffect(() => {
    if (!db || !dataSelecionada || !ambienteSelecionado) return;

    setLoadingReservas(true);
    const q = query(
      collection(db, "reservas"),
      where("data", "==", dataSelecionada),
      where("ambienteId", "==", ambienteSelecionado)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const listaReservas: Reserva[] = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Reserva, "id">),
        }));
        setReservas(listaReservas);
        setLoadingReservas(false);
      },
      (error) => {
        console.error("Erro ao buscar reservas:", error);
        setLoadingReservas(false);
      }
    );

    return () => unsubscribe();
  }, [db, dataSelecionada, ambienteSelecionado]);

  // Monitora reservas para o relatório
  useEffect(() => {
    if (!db) return;

    const q = query(collection(db, "reservas"));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const listaReservas: Reserva[] = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...(doc.data() as Omit<Reserva, "id">),
        }));

        const listaComNomes: RelatorioReserva[] = listaReservas.map(
          (reserva) => ({
            ...reserva,
            nomeAmbiente:
              ambientes.find((amb) => amb.id === reserva.ambienteId)?.nome ||
              "Desconhecido",
          })
        );
        setRelatorioReservas(
          listaComNomes.sort((a, b) => a.horario.localeCompare(b.horario))
        );
      },
      (error) => {
        console.error("Erro ao buscar reservas para o relatório:", error);
      }
    );

    return () => unsubscribe();
  }, [db, ambientes]);

  const handleHorarioSelection = (horario: string, isChecked: boolean) => {
    if (isChecked) {
      setHorariosSelecionados([...horariosSelecionados, horario]);
    } else {
      setHorariosSelecionados(
        horariosSelecionados.filter((h) => h !== horario)
      );
    }
  };

  const loginComGoogle = () => {
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    signInWithPopup(auth, provider).catch((error) => {
      setMensagem({ tipo: "erro", texto: error.message });
    });
  };

  const logout = () => {
    if (!auth) return;
    signOut(auth).catch((error) => {
      setMensagem({ tipo: "erro", texto: error.message });
    });
  };

  const salvarReservas = async () => {
    if (!db || !user || !ambienteSelecionado || !dataSelecionada) {
      setMensagem({
        tipo: "erro",
        texto: "Preencha todos os campos para reservar.",
      });
      return;
    }

    const conflitos = horariosSelecionados.filter((h) =>
      reservas.some((r) => r.horario === h)
    );
    if (conflitos.length > 0) {
      setMensagem({
        tipo: "erro",
        texto: `Os seguintes horários já estão reservados: ${conflitos.join(
          ", "
        )}`,
      });
      return;
    }

    try {
      const promessasDeSalvar = horariosSelecionados.map((horario) =>
        addDoc(collection(db, "reservas"), {
          ambienteId: ambienteSelecionado,
          data: dataSelecionada,
          horario: horario,
          turma: turmaSelecionada,
          professor: professorSelecionado,
          usuarioId: user.uid,
          usuarioNome: user.displayName || "Usuário Desconhecido",
          criadoEm: new Date().toISOString(),
        })
      );
      await Promise.all(promessasDeSalvar);
      setMensagem({
        tipo: "sucesso",
        texto: "Reservas realizadas com sucesso!",
      });
      setHorariosSelecionados([]);
    } catch (error: any) {
      setMensagem({
        tipo: "erro",
        texto: "Erro ao salvar reservas: " + error.message,
      });
    }
  };

  const excluirReserva = async (id: string) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, "reservas", id));
      setMensagem({ tipo: "sucesso", texto: "Reserva excluída com sucesso!" });
    } catch (error: any) {
      setMensagem({
        tipo: "erro",
        texto: "Erro ao excluir reserva: " + error.message,
      });
    }
  };

  if (loadingFirebase || loadingUser) {
    return (
      <div
        className="flex items-center justify-center min-h-screen"
        style={{ color: "#333" }}
      >
        <p>Carregando...</p>
      </div>
    );
  }

  return (
    <>
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
          body {
            font-family: 'Inter', sans-serif;
            margin: 0;
            background-color: #f7fafc;
          }
          .min-h-screen {
            min-height: 100vh;
          }
          .font-sans {
            font-family: 'Inter', sans-serif;
          }
        `}
      </style>
      <div className="p-8 max-w-4xl mx-auto font-sans bg-gray-50 min-h-screen text-gray-800">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-700">
            Sistema de Reserva de Ambientes
          </h1>
          {user ? (
            <div className="flex items-center space-x-4">
              <h2 className="text-lg text-gray-600">
                Olá, {user.displayName || "Usuário"}
              </h2>
              <button
                onClick={logout}
                className="px-4 py-2 bg-red-600 text-white rounded-lg shadow hover:bg-red-700 transition"
              >
                Sair
              </button>
            </div>
          ) : (
            <button
              onClick={loginComGoogle}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg shadow hover:bg-blue-700 transition"
            >
              <GoogleIcon />
              <span className="ml-2">Entrar com Google</span>
            </button>
          )}
        </div>

        <div className="mb-6 flex justify-center space-x-4">
          <button
            onClick={() => setView("reserva")}
            className={`px-6 py-2 rounded-lg font-semibold transition ${
              view === "reserva"
                ? "bg-blue-500 text-white shadow-lg"
                : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-100"
            }`}
          >
            Fazer Reserva
          </button>
          <button
            onClick={() => setView("relatorio")}
            className={`px-6 py-2 rounded-lg font-semibold transition ${
              view === "relatorio"
                ? "bg-blue-500 text-white shadow-lg"
                : "bg-white text-gray-700 border border-gray-300 hover:bg-gray-100"
            }`}
          >
            Relatório de Reservas
          </button>
        </div>

        {mensagem && (
          <div
            className={`p-4 rounded-lg mb-6 flex justify-between items-center shadow-md ${
              mensagem.tipo === "sucesso"
                ? "bg-green-100 text-green-700 border border-green-200"
                : "bg-red-100 text-red-700 border border-red-200"
            }`}
          >
            <span>{mensagem.texto}</span>
            <button
              onClick={() => setMensagem(null)}
              className="text-gray-500 hover:text-gray-700 transition"
            >
              <CloseIcon />
            </button>
          </div>
        )}

        {view === "reserva" && (
          <div className="p-6 bg-white rounded-lg shadow-xl">
            <h2 className="text-xl font-semibold mb-4 text-gray-700">
              Fazer uma Nova Reserva
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label htmlFor="data" className="block text-gray-600 mb-1">
                  Data
                </label>
                <input
                  type="date"
                  id="data"
                  value={dataSelecionada}
                  onChange={(e) => setDataSelecionada(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
                />
              </div>
              <div>
                <label htmlFor="ambiente" className="block text-gray-600 mb-1">
                  Ambiente
                </label>
                <select
                  id="ambiente"
                  value={ambienteSelecionado}
                  onChange={(e) => setAmbienteSelecionado(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {ambientes.map((amb) => (
                    <option key={amb.id} value={amb.id}>
                      {amb.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="turma" className="block text-gray-600 mb-1">
                  Turma
                </label>
                <select
                  id="turma"
                  value={turmaSelecionada}
                  onChange={(e) => setTurmaSelecionada(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  <option value="">Selecione a Turma</option>
                  {turmasExemplo.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="professor" className="block text-gray-600 mb-1">
                  Professor
                </label>
                <select
                  id="professor"
                  value={professorSelecionado}
                  onChange={(e) => setProfessorSelecionado(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  <option value="">Selecione o Professor</option>
                  {professoresExemplo.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <h3 className="text-lg font-medium mb-2 text-gray-700">Horários</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {horariosExemplo.map((h, i) => {
                const reservado = reservas.some((r) => r.horario === h);
                const isChecked = horariosSelecionados.includes(h);

                return (
                  <div key={i}>
                    <label
                      className={`flex items-center p-3 rounded-lg shadow transition cursor-pointer ${
                        reservado
                          ? "bg-gray-200 text-gray-500"
                          : "bg-white hover:bg-blue-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={reservado}
                        onChange={(e) =>
                          handleHorarioSelection(h, e.target.checked)
                        }
                        className="form-checkbox text-blue-600 h-5 w-5"
                      />
                      <span className="ml-2">{h}</span>
                    </label>
                  </div>
                );
              })}
            </div>

            <button
              onClick={salvarReservas}
              disabled={!user || horariosSelecionados.length === 0}
              className={`mt-6 w-full py-3 rounded-lg font-semibold text-white transition ${
                user && horariosSelecionados.length > 0
                  ? "bg-green-600 hover:bg-green-700 shadow-lg"
                  : "bg-gray-400 cursor-not-allowed"
              }`}
            >
              Confirmar Reserva
            </button>
          </div>
        )}

        {view === "relatorio" && (
          <div className="p-6 bg-white rounded-lg shadow-xl">
            <h2 className="text-xl font-semibold mb-4 text-gray-700">
              Todas as Reservas
            </h2>
            {loadingReservas ? (
              <p className="text-center text-gray-500">
                Carregando reservas...
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full bg-white rounded-lg shadow-md">
                  <thead>
                    <tr className="text-left border-b border-gray-200">
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Ambiente
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Data
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Horário
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Turma
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Professor
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Responsável
                      </th>
                      <th className="py-3 px-4 font-semibold text-gray-600">
                        Ações
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorioReservas.map((r) => (
                      <tr
                        key={r.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition"
                      >
                        <td className="py-3 px-4">{r.nomeAmbiente}</td>
                        <td className="py-3 px-4">{r.data}</td>
                        <td className="py-3 px-4">{r.horario}</td>
                        <td className="py-3 px-4">{r.turma}</td>
                        <td className="py-3 px-4">{r.professor}</td>
                        <td className="py-3 px-4">{r.usuarioNome}</td>
                        <td className="py-3 px-4 text-center">
                          {user && r.usuarioId === user.uid ? (
                            <button
                              onClick={() => excluirReserva(r.id)}
                              className="text-red-500 hover:text-red-700 transition"
                            >
                              Excluir
                            </button>
                          ) : (
                            <span>-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};

export default App;

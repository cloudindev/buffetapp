import { notFound } from "next/navigation";

/** Company details come from env (LEGAL_*) so each deployment shows its own titular. */
const company = () => ({
  name: process.env.LEGAL_COMPANY_NAME ?? "BuffetApp",
  nif: process.env.LEGAL_COMPANY_NIF ?? "",
  address: process.env.LEGAL_COMPANY_ADDRESS ?? "España",
  email: process.env.LEGAL_CONTACT_EMAIL ?? "hola@buffetapp.es",
  domain: (process.env.APP_URL ?? "https://buffetapp.es").replace(/^https?:\/\//, ""),
});

const DOCS = {
  "aviso-legal": { title: "Aviso legal", body: avisoLegal },
  privacidad: { title: "Política de privacidad", body: privacidad },
  cookies: { title: "Política de cookies", body: cookies },
} as const;

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  return { title: DOCS[doc as keyof typeof DOCS]?.title ?? "Legal" };
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  const d = DOCS[doc as keyof typeof DOCS];
  if (!d) notFound();
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-4 [&_p]:leading-relaxed [&_p]:text-muted [&_li]:text-muted [&_table]:w-full [&_td]:border-b [&_td]:border-border [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_td]:text-sm [&_th]:pb-2 [&_th]:text-left [&_th]:text-sm">
      <h1 className="font-display text-4xl md:text-5xl">{d.title}</h1>
      <p className="mt-2 text-sm text-subtle">Última actualización: diciembre de 2026</p>
      {d.body(company())}
    </article>
  );
}

type C = ReturnType<typeof company>;

function avisoLegal(c: C) {
  return (
    <>
      <h2>Titular del sitio</h2>
      <p>
        En cumplimiento del artículo 10 de la Ley 34/2002, de Servicios de la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se informa de que el sitio web {c.domain} es titularidad de <b>{c.name}</b>
        {c.nif && <>, con NIF {c.nif}</>}, con domicilio en {c.address}. Contacto: <a className="text-accent" href={`mailto:${c.email}`}>{c.email}</a>.
      </p>
      <h2>Objeto</h2>
      <p>BuffetApp es un software como servicio (SaaS) para restaurantes que permite gestionar pedidos por rondas desde tablets y móviles, cocina, impresión de comandas y caja. El acceso al panel de gestión requiere registro.</p>
      <h2>Condiciones de uso</h2>
      <p>El usuario se compromete a hacer un uso adecuado de los contenidos y servicios, a no emplearlos para actividades ilícitas y a no intentar acceder a áreas restringidas de los sistemas. Los comensales solo pueden pedir en mesas abiertas por el personal del restaurante.</p>
      <h2>Propiedad intelectual</h2>
      <p>El software, el diseño, los textos y los logotipos de BuffetApp pertenecen a su titular. Los contenidos que cada restaurante publica (cartas, fotografías, marcas) pertenecen a ese restaurante, que garantiza disponer de los derechos necesarios.</p>
      <h2>Responsabilidad</h2>
      <p>La información de alérgenos de cada carta la introduce y mantiene el restaurante, que es el responsable de su exactitud conforme al Reglamento (UE) 1169/2011. El titular no se hace responsable de los daños derivados de un uso indebido del servicio ni de interrupciones causadas por terceros.</p>
      <h2>Legislación aplicable</h2>
      <p>Estas condiciones se rigen por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales que correspondan conforme a la normativa de consumidores, o en su defecto a los del domicilio del titular.</p>
    </>
  );
}

function privacidad(c: C) {
  return (
    <>
      <h2>Responsable del tratamiento</h2>
      <p>{c.name}{c.nif && ` (NIF ${c.nif})`}, {c.address}. Contacto: <a className="text-accent" href={`mailto:${c.email}`}>{c.email}</a>.</p>
      <h2>Qué datos tratamos y para qué</h2>
      <table>
        <thead><tr><th>Interesado</th><th>Datos</th><th>Finalidad</th><th>Base jurídica</th></tr></thead>
        <tbody>
          <tr><td>Clientes (restaurantes)</td><td>Nombre, email, datos de la organización, facturación</td><td>Prestar el servicio, facturar, soporte</td><td>Ejecución del contrato (art. 6.1.b RGPD)</td></tr>
          <tr><td>Personal del restaurante</td><td>Nombre, rol, PIN (cifrado), acciones realizadas</td><td>Control de acceso y trazabilidad de operaciones</td><td>Interés legítimo del restaurante (art. 6.1.f)</td></tr>
          <tr><td>Comensales</td><td>Identificador técnico del dispositivo, IP cifrada (hash) y navegador</td><td>Unirse a la mesa, evitar pedidos fraudulentos</td><td>Interés legítimo (art. 6.1.f)</td></tr>
          <tr><td>Contacto web</td><td>Nombre, email, mensaje</td><td>Responder a la solicitud</td><td>Consentimiento (art. 6.1.a)</td></tr>
        </tbody>
      </table>
      <h2>Encargado del tratamiento</h2>
      <p>Respecto de los datos de su personal y de sus comensales, cada restaurante es responsable del tratamiento y BuffetApp actúa como encargado conforme al art. 28 RGPD, siguiendo sus instrucciones.</p>
      <h2>Conservación</h2>
      <ul>
        <li>Los hashes de IP de los comensales se eliminan automáticamente a los 30 días.</li>
        <li>Los datos de pedidos y facturación se conservan durante los plazos legales (6 años, Código de Comercio).</li>
        <li>Las cuentas se eliminan a petición del titular o al finalizar el contrato, salvo obligaciones legales.</li>
      </ul>
      <h2>Destinatarios</h2>
      <p>Proveedores de infraestructura en la UE (alojamiento, base de datos, almacenamiento), procesador de pagos (Stripe) y envío de emails transaccionales (Resend), con las garantías del RGPD. No se ceden datos a terceros salvo obligación legal.</p>
      <h2>Derechos</h2>
      <p>Puedes ejercer los derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a {c.email}. Si consideras que el tratamiento no es adecuado, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).</p>
    </>
  );
}

function cookies(c: C) {
  return (
    <>
      <p>{c.domain} solo utiliza cookies técnicas necesarias para el funcionamiento del servicio. No usamos cookies de publicidad ni de analítica de terceros, por lo que no es necesario tu consentimiento (art. 22.2 LSSI-CE).</p>
      <table>
        <thead><tr><th>Cookie</th><th>Finalidad</th><th>Duración</th></tr></thead>
        <tbody>
          <tr><td>ba.session_token</td><td>Sesión del panel de gestión</td><td>7 días</td></tr>
          <tr><td>ba_org</td><td>Organización seleccionada en el panel</td><td>1 año</td></tr>
          <tr><td>ba_device</td><td>Emparejamiento de la tablet o pantalla del restaurante</td><td>5 años</td></tr>
          <tr><td>ba_staff</td><td>Sesión del empleado identificado con PIN</td><td>12 horas (caduca por inactividad)</td></tr>
          <tr><td>ba_guest</td><td>Mantener al comensal unido a su mesa</td><td>12 horas (se revoca al cobrar)</td></tr>
          <tr><td>NEXT_LOCALE</td><td>Idioma elegido</td><td>1 año</td></tr>
        </tbody>
      </table>
      <p>Además, las tablets guardan en el almacenamiento local del navegador una copia de la carta y una cola de pedidos pendientes para funcionar sin conexión.</p>
      <p>Puedes borrar las cookies desde la configuración de tu navegador; algunas funciones dejarán de estar disponibles.</p>
    </>
  );
}

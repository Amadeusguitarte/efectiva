import { MessageCircle } from "lucide-react";
import Link from "next/link";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/config/site";

const PREGUNTAS: { pregunta: string; respuesta: React.ReactNode }[] = [
  {
    pregunta: "¿Quién ve mis documentos?",
    respuesta:
      "Solo tú y el equipo de Insolvencia Efectiva que lleva tu caso. Se guardan en un almacenamiento privado: no son públicos y los enlaces para verlos caducan al minuto.",
  },
  {
    pregunta: "¿Para qué los usan?",
    respuesta: (
      <>
        Solo para estudiar tu caso y preparar tu proceso de insolvencia, como lo autorizaste al
        aceptar nuestra{" "}
        <Link href="/politica-de-privacidad" className="text-primary underline">
          política de tratamiento de datos
        </Link>{" "}
        (Ley 1581 de 2012). Allí también se explica cómo conocer, actualizar o rectificar tus datos.
      </>
    ),
  },
  {
    pregunta: "Cargué un archivo equivocado, ¿lo puedo borrar?",
    respuesta:
      "Sí. Mientras el documento no esté completo, toca «Quitar» junto al archivo y sube el correcto.",
  },
  {
    pregunta: "No tengo un documento o no lo puedo conseguir",
    respuesta:
      "Escríbenos por WhatsApp antes de pagar trámites o dar vueltas: te decimos si hay otra forma de probarlo o si en tu caso no hace falta.",
  },
  {
    pregunta: "El archivo no carga",
    respuesta:
      "Revisa tu conexión y que sea un PDF, un Word, un Excel o una foto (JPG o PNG) de menos de 10 MB. Si es un PDF con contraseña, quítasela o envíanos una foto. Si sigue fallando, escríbenos.",
  },
  {
    pregunta: "¿Tengo que cargar todo el mismo día?",
    respuesta:
      "No. Lo que subas queda guardado y puedes seguir después. Pero mientras antes tengamos todo, antes podemos radicar tu solicitud.",
  },
];

/** Preguntas frecuentes de la carga de documentos y botón de ayuda por WhatsApp. */
export function PreguntasDocumentos() {
  return (
    <section aria-labelledby="preguntas-documentos" className="rounded-2xl border bg-card p-5">
      <h2 id="preguntas-documentos" className="text-lg font-semibold text-foreground">
        Preguntas frecuentes
      </h2>
      <Accordion type="single" collapsible className="mt-1">
        {PREGUNTAS.map((item) => (
          <AccordionItem key={item.pregunta} value={item.pregunta}>
            <AccordionTrigger className="text-left text-base">{item.pregunta}</AccordionTrigger>
            <AccordionContent className="text-base text-muted-foreground">
              {item.respuesta}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <Button asChild variant="outline" className="mt-4 w-full sm:w-auto">
        <a
          href={whatsappUrl("Hola, tengo una duda sobre los documentos que debo cargar.")}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle />
          ¿Otra duda? Escríbenos por WhatsApp
        </a>
      </Button>
    </section>
  );
}

'use client';

import { useEffect, useState } from 'react';

interface UsuarioDB {
  id: number;
  nombre: string;
  correo: string;
  username: string;
  rol: 'Administrador' | 'Capturista' | 'Auditor' | string;
  estado: 'Activo' | 'Inactivo' | string;
}

export interface PermisosEstructura {
  rol: string | null;
  cargado: boolean;
  servicioNoDisponible: boolean;

  // Dashboard y Visualización de Módulos
  puedeVerUsuarios: boolean;
  puedeVerProductos: boolean;
  puedeVerRespaldos: boolean;

  // Acciones CRUD
  puedeEditarUsuarios: boolean;
  puedeEditarProductos: boolean;

  // Administrador exclusivo para respaldos
  esAdmin: boolean;
}

export function usePermisos(): PermisosEstructura {
  const [rol, setRol] = useState<string | null>(null);
  const [cargado, setCargado] = useState<boolean>(false);
  const [servicioNoDisponible, setServicioNoDisponible] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const obtenerPermisosDinamicos = async () => {
      try {
        const response = await fetch('/api/auth', { cache: 'no-store', signal: controller.signal });
        if (response.status >= 500) throw new Error();
        const account: UsuarioDB | null = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) setRol(account?.estado === 'Activo' ? account.rol : null);
      } catch {
        if (!controller.signal.aborted) {
          setRol(null);
          setServicioNoDisponible(true);
        }
      } finally {
        if (!controller.signal.aborted) setCargado(true);
      }
    };

    obtenerPermisosDinamicos();
    return () => controller.abort();
  }, []);

  return {
    rol,
    cargado,
    servicioNoDisponible,

    // VISUALIZACIÓN EN DASHBOARD (Admin y Auditor ven todo. Capturista solo productos)
    puedeVerUsuarios: rol === 'Administrador' || rol === 'Auditor',
    puedeVerProductos: rol === 'Administrador' || rol === 'Auditor' || rol === 'Capturista',
    puedeVerRespaldos: rol === 'Administrador' || rol === 'Auditor',

    // PERMISOS DE EDICIÓN / CRUD
    puedeEditarUsuarios: rol === 'Administrador',
    puedeEditarProductos: rol === 'Capturista', // <-- CORRECCIÓN CLAVE: Admin NO puede editar, solo lectura

    // PERMISO DE GENERACIÓN DE RESPALDO JSON (Restricción explícita en botones)
    esAdmin: rol === 'Administrador',
  };
}

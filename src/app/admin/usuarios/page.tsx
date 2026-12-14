import { getUsuarios, getDistinctRoles } from "./actions";
import UsuariosClient from "./UsuariosClient";
import RoleBlocker from "@/components/ui/RoleBlocker";

export const dynamic = 'force-dynamic';

export default async function UsuariosPage() {
  const usuariosRes = await getUsuarios();
  const rolesRes = await getDistinctRoles();

  const usuarios = usuariosRes.success ? usuariosRes.data : [];
  const roles = rolesRes.success && rolesRes.data!.length > 0 
    ? rolesRes.data 
    : ["Administrador", "Tecnico", "Vendedor"];

  return (
    <RoleBlocker requiredPermission="gestionar_usuarios" moduleName="Gestión de Usuarios">
      <UsuariosClient initialUsuarios={usuarios || []} rolesDisponibles={roles || []} />
    </RoleBlocker>
  );
}

// Only public application configuration belongs here. Do not add credentials.
// Leave unconfigured until tenant security, service deployment and acceptance tests pass.
export const auditService=Object.freeze({endpoint:'',scope:''});

// Do not enable until the restricted SharePoint list, delegated consent, role assignment, and live acceptance checks pass.
export const sharedAssetAudit=Object.freeze({enabled:false,siteId:'',listId:'',clientId:'',scope:'Lists.SelectedOperations.Selected'});

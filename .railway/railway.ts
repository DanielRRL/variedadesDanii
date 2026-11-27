import { defineRailway, github, postgres, project, service, volume } from "railway/iac";

export default defineRailway(() => {
  const Postgres = postgres("Postgres", { region: "sfo" });
  Postgres.deploy = { multiRegionConfig: { sfo: { numReplicas: 1 } } };
  Postgres.networking = { privateNetworkEndpoint: "postgres", tcpProxies: { "5432": {} } };
  const postgresVolume = volume("postgres-volume", { alerts: { usage: { "100": {}, "80": {}, "95": {} } }, allowOnlineResize: true, region: "sfo", sizeMB: 500 });
  const variedadesDaniiBackendVD = service("variedadesDaniiBackendVD", {
    source: github("DanielRRL/variedadesDanii", { branch: "main", checkSuites: false, rootDirectory: "/backendVD" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "/backendVD/Dockerfile" },
    healthcheck: "/api/health",
    replicas: { "sfo": 1 },
    networking: { privateNetworkEndpoint: "variedadesdanii" },
  });
  const variedadesDaniiFrontendVD = service("variedadesDaniiFrontendVD", {
    source: github("DanielRRL/variedadesDanii", { branch: "main", checkSuites: false, rootDirectory: "/frontendVD" }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "/frontendVD/Dockerfile" },
    healthcheck: "/",
    replicas: { "sfo": 1 },
    domains: ["variedadesdanii.com", "www.variedadesdanii.com"],
    networking: { privateNetworkEndpoint: "variedadesdaniifrontendvd" },
  });

  return project("variedades-danni", {
    variables: { managed: false },
    resources: [Postgres, variedadesDaniiBackendVD, variedadesDaniiFrontendVD, postgresVolume],
  });
});

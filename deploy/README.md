# Kubernetes за учебна среда

## Старт с една команда

Инсталирайте Node.js 24 с npm, Docker, [k3d](https://k3d.io/stable/) и `kubectl`. Стартирайте локалния Docker и изпълнете командата от корена на проекта. За първото изтегляне на образите е нужен интернет. За картата браузърът зарежда плочки от OpenStreetMap.

```sh
npm run k8s:up
```

Използвайте `npm run launch`, за да отворите и страницата за вход в системния браузър. Тази команда подава `--open` и изчаква двата локални порта. При недостъпен браузър използвайте отпечатания адрес. Затварянето на терминала прекратява достъпа през портовете.

Скриптът работи без предварително инсталиране на npm пакети. Може да стартирате и `node scripts/k8s-up.js`. По подразбиране той управлява само локалния k3d клъстер `municipal-property-platform`, независимо от текущия контекст.

- При първи старт създава един K3s сървър с API на `127.0.0.1:16443` и изключен Traefik. Оставете свободни портове 16443, 15050 и 18025.
- При следващ старт използва работещия клъстер или стартира спрения. Създаването и стартирането имат отделен срок от 180 секунди.
- За всяко изпълнение зарежда частен временен kubeconfig от k3d и го изтрива при нормално приключване. Не превключва глобалния контекст. Не се свързва с избрания по подразбиране Kubernetes API.
- Docker изгражда образа локално и k3d го зарежда в клъстера. Скриптът не публикува образи. С `--image` може да подадете доверен образ, достъпен за възлите, с конкретен таг или SHA-256 digest.
- `--context` е изричен избор на друг съществуващ локален контекст. При отдалечен адрес на Kubernetes API скриптът спира преди разгръщането. За kind, k3d и minikube са нужни съответните инструменти за зареждане на образа. За Docker Desktop е нужно общо хранилище на образите. Клъстерът трябва да осигурява CoreDNS, мрежови политики и StorageClass за два RWO тома (5 и 2 GiB).

За временно спиране затворете връзките с Ctrl+C и изпълнете следната команда. При следващото `npm run k8s:up` клъстерът ще стартира отново.

```sh
k3d cluster stop municipal-property-platform
```

### Какво се случва при стартиране

1. [Демо конфигурацията](../deploy-demo/kustomization.yaml) прилага базовите ресурси в `municipal-demo`. Няма публичен Ingress. Мрежовата политика блокира входящите връзки към портала от други подове. Само за този локален режим се използва HTTP към `127.0.0.1` без доверен proxy.
2. При първото стартиране се създават три случайни комплекта тайни чрез стандартния вход на `kubectl`. Повторният старт запазва Secrets, томовете и съществуващия Job. При липсващи тайни и налична база възстановете оригиналните Secrets от защитено копие.
3. След готовност на `statefulset/mongo` и `deployment/mailpit` се създава `job/demo-seed` при нужда и се прилага `deployment/portal`. На всеки 2,5 секунди се проверяват желаната версия, готовите реплики и резултатът на Job. Порталът използва `/readyz` за връзката с MongoDB.
4. След успешна проверка на всички ресурси се отварят двете връзки към `127.0.0.1`. Когато и двете слушат, се отпечатват [входът](http://127.0.0.1:15050/login), [каталогът](http://127.0.0.1:15050/catalog) и [Mailpit](http://127.0.0.1:18025). Използвайте точно този адрес за вход и потвърждение на профил. Ctrl+C затваря връзките. Клъстерът и данните остават.
5. За автоматизация изпълнете `npm run --silent k8s:up -- --no-forward`. Командата завършва след готовност на четирите ресурса. Прогресът е в stderr, резултатът е в stdout. При грешка процесът връща ненулев код. Общият срок за готовност по подразбиране е 600 секунди след прилагане на инфраструктурата.

### Достъп и диагностика

При диагностика използвайте отделен терминал. Следната команда за Bash и Zsh създава локален kubeconfig чрез k3d и задава пътя само в този терминал. Пазете файла като администраторска тайна. Не го добавяйте в Git. При използване на друг локален контекст подавайте него вместо тези настройки.

```sh
export KUBECONFIG="$(k3d kubeconfig write municipal-property-platform)"
kubectl config current-context
# k3d-municipal-property-platform
```

Профилите са `citizen@municipal.test`, `staff@municipal.test` и `admin@municipal.test`. След като проверите контекста, изведете само необходимата парола. В командата заменете CITIZEN със STAFF или ADMIN според ролята. Не споделяйте паролите или съдържанието на Secret.

```sh
kubectl -n municipal-demo get secret demo-credentials -o go-template='{{index .data "SEED_CITIZEN_PASSWORD" | base64decode}}{{"\n"}}'
```

При грешка проверете ресурсите в същия контекст. Ако сте използвали `--context`, добавете го и към командите за проверка.

```sh
kubectl -n municipal-demo get deployments,statefulsets,jobs,pods,pvc
kubectl -n municipal-demo get events --sort-by=.metadata.creationTimestamp
kubectl -n municipal-demo logs job/demo-seed
```

При `Pending` проверете томовете и свободните ресурси. При `ErrImageNeverPull` заредете образа във възлите или използвайте `--image`. При зает локален порт освободете го и повторете командата. При окончателно неуспешен Job първо отстранете причината. За нов опит премахнете само неуспешния `job/demo-seed` в учебния namespace и стартирайте отново.

## Отделен вариант с HTTPS и Ingress

Този раздел е за ръчно разгръщане с домейн. Командата `npm run k8s:up` не използва този режим.

Манифестите са за изолиран namespace `municipal`, една реплика на монолита и самостоятелен MongoDB StatefulSet. Ползват се Mailpit и Job за синтетични данни. Не използвайте този комплект за реални граждански данни.

### Предпоставки

- Работещ StorageClass по подразбиране за RWO томовете от 5 GiB и 2 GiB, CNI с NetworkPolicy, CoreDNS с етикет `k8s-app=kube-dns` в `kube-system`. При NodeLocal DNS настройте отделно изходящото правило.
- Traefik с клас `traefik` в namespace `traefik`, принудителен HTTPS на входа, ограничение на заявките около 11 MiB и точно един доверен proxy. Променете namespace в `network.yaml`, ако е различен. Забранете директния достъп до порт 5050. При допълнителен proxy прегледайте доверените адреси и IP лимитите.
- Заменете `portal.example.org` в `ingress.yaml` и `portal.yaml` с реално DNS име. Подгответе TLS сертификат за него.
- Заредете локалния образ `municipal-property-platform:0.1.0` във всички възли или посочете свой registry чрез `newName` и `newTag` в `kustomization.yaml`. Архитектурата на образа трябва да съответства на възлите. При нова версия използвайте нов таг. Завършен Job не се обновява като Deployment.

### Команди от корена на проекта

```sh
docker build -t municipal-property-platform:0.1.0 .
kubectl kustomize deploy | kubeconform -strict -summary -kubernetes-version 1.35.0
kubectl config current-context
```

Следващите команди променят избрания клъстер. Първо осигурете образа и заменете примерните пътища до сертификата и ключа. Генераторът отказва да презапише съществуваща директория. Пазете тези тайни отделно от изходния код и локалната база.

```sh
node scripts/cluster-secrets.js
kubectl apply -f deploy/namespace.yaml
kubectl -n municipal create secret generic mongo-credentials --from-env-file=deploy/.secrets/mongo
kubectl -n municipal create secret generic portal-credentials --from-env-file=deploy/.secrets/portal
kubectl -n municipal create secret generic demo-credentials --from-env-file=deploy/.secrets/demo
kubectl -n municipal create secret tls portal-tls --cert=/path/to/fullchain.pem --key=/path/to/key.pem
kubectl apply -k deploy
kubectl -n municipal rollout status statefulset/mongo
kubectl -n municipal wait --for=condition=complete job/demo-seed --timeout=240s
kubectl -n municipal rollout status deployment/portal
kubectl -n municipal port-forward deployment/mailpit 8025:8025
```

Отворете тестовата поща през `http://127.0.0.1:8025`. Паролите са в `deploy/.secrets/demo`. Mailpit няма публичен Service за уеб интерфейса. Job получава само URI на приложението и демо паролите. Приложението не получава root паролата. MongoDB създава потребителя `portal` с readWrite само в `municipal` при инициализация на празен том. Смяната на Secret не сменя автоматично съществуваща парола в базата.

## Оперативни граници

Startup и liveness проверяват процеса. Readiness проверява и MongoDB. При временно отпаднала база живият процес се изважда от трафика. При първоначално неуспешно свързване процесът излиза и Kubernetes го стартира отново. Схемите използват RBAC на приложението, без нужда от достъп до Kubernetes API от контейнерите.

`Recreate` избягва едновременен достъп от два процеса до тома за файлове и има пауза при обновяване. Един MongoDB възел не осигурява висока наличност. PVC не е архив. Осигурете защитени съгласувани копия на базата и файловете и отделно съхранение на ключовете. Активирайте криптиране на Secrets при съхранение и ограничете RBAC за четене, exec и port-forward.

За реално внедряване премахнете demo Job, demo Secret и Mailpit. Осигурете проверено създаване на първи администратор, SMTP с TLS и подходящо egress правило, TLS до MongoDB, управление на ключове и възстановяване от архив. Този пример използва HTTP и MongoDB в изолираната мрежа зад TLS входа. За много реплики са нужни споделени лимити и общо файлово хранилище.

---
title: Can We Reverse Engineer a Neural Network's Mind?
date: '2026-12-21'
author: Swathi Baskar
authorUsername: SwathiiBaskar
authorAvatar: 'https://github.com/SwathiiBaskar.png'
summary: >-
  A technical visualization of a Transformer's internal computational circuits,
  highlighting interconnected neurons, attention heads, feature representations
  and information pathways.
targetPortals:
  - main-portal
  - ai-ml-portal
vertical: ai-ml
coverImage: /uploads/1797874514925-image.webp
tags:
  - ai-ml
  - DeepLearning
  - TransformerArchitecture
---
### Mechanistic Interpretability: Moving Beyond Inputs and Outputs to Uncover the Hidden Algorithms Inside Neural Networks

Imagine asking a Large Language Model a fairly simple question:

"What is the capital of Japan?"

It responds almost instantly.

"Tokyo."

Now, here's something I want you to think about.

We know the input. We know the output. We can even inspect the model's architecture, its weights, its layers, and the millions or billions of numerical operations happening inside it.

But can we explain exactly how the model arrived at that answer?

Which internal representations were activated? What information was retrieved? Which computational pathways contributed to the prediction? How did those individual computations interact to produce the final token?

We might know what the model predicted. We might even have an explanation of which input tokens influenced its response.

But do we actually know what happened INSIDE the network?

This is where things get interesting.

For years, we have been building increasingly sophisticated neural networks, often without being able to explain the precise algorithms they learn during training.

We give them data, optimize their parameters, evaluate their performance, and deploy them.

But somewhere between the input and the output, there is an enormous amount of computation that we still struggle to understand.

And what if we could reverse engineer those computations?

Not merely observe which input contributed to a prediction, but identify the actual internal mechanisms responsible for producing it.

Welcome to **MECHANISTIC INTERPRETABILITY**.

Let's break this down!

### 1. THE BLACK BOX PROBLEM: KNOWING WHAT HAPPENED VS UNDERSTANDING HOW IT HAPPENED

You might have come across the term Explainable AI (XAI).

Let's say we build an image classification model that predicts whether an image contains a cat or a dog.

The model predicts Cat.

Now, we want to understand why it made that prediction.

We could use techniques such as:

- **Saliency Maps:** Identifying which input pixels influence the prediction.
- **Grad-CAM:** Highlighting regions in an image that contribute strongly to a particular class prediction.
- **SHAP:** Estimating the contribution of individual input features to a prediction.
- **LIME:** Approximating the model's behaviour locally using an interpretable surrogate model.

These methods help us understand aspects of the relationship between inputs and outputs.

But notice something.

Knowing that a particular region of an image influenced the prediction does not necessarily explain what computations happened inside the neural network to recognize that region as a cat.

We are explaining the output, but we haven't necessarily reconstructed the internal computation.

This distinction takes us to mechanistic interpretability.

Traditional post-hoc explainability often asks:

**WHY did the model produce this output?**

Mechanistic interpretability asks something deeper:

**HOW is the model computationally implementing the behaviour that produced this output?**

The objective is to reverse engineer the learned algorithms inside neural networks and describe them using human-understandable computational structures.

Think about it this way.

Imagine opening a calculator and observing that it produces the correct result whenever you enter two numbers.

That's behavioural verification.

Now imagine opening its internal circuitry, identifying the individual components responsible for arithmetic operations, tracing how information flows between them, and reconstructing the algorithm being executed.

That's much closer to what mechanistic interpretability is trying to accomplish.

And there is a fundamental difference between observing a system's behaviour and understanding the mechanism that generates it.

### 2. CAN WE SIMPLY LOOK AT INDIVIDUAL NEURONS?

Now, let's get into the internals.

A neural network contains multiple layers of computational units. During a forward pass, these units receive numerical inputs, perform transformations, and produce activations.

So, naturally, one might assume that understanding the network simply means understanding what each neuron does.

For instance:

- Neuron 1 detects cats.
- Neuron 2 detects dogs.
- Neuron 3 detects cars.

Sounds convenient, right?

Unfortunately, neural networks are not necessarily organized that neatly.

Researchers have observed that individual neurons can respond to multiple, seemingly unrelated patterns.

This phenomenon is known as **POLYSEMANTICITY**.

A neuron might activate in contexts involving a particular programming syntax, a geographical entity, and an entirely different semantic pattern.

So, if we inspect the activation of that neuron, what exactly are we supposed to conclude?

Which concept does it represent?

And why does it participate in multiple seemingly unrelated computations?

This problem becomes even more interesting when we introduce another concept.

### SUPERPOSITION: WHEN THE NUMBER OF FEATURES EXCEEDS THE NUMBER OF NEURONS

Let's assume a neural network has 512 neurons in a particular layer.

Would it be reasonable to assume that the network can represent only 512 independent concepts?

Not necessarily.

Neural networks can represent more features than they have neurons by distributing those features across combinations of activation dimensions.

This is called **SUPERPOSITION**.

Instead of assigning one neuron to one concept, a network can represent multiple features using different directions in its activation space.

Let's visualize the distinction.

In a simple representation, each concept could correspond to an individual neuron.

But under superposition, multiple concepts may be represented using overlapping combinations of neurons.

The network can distinguish these features through their different activation patterns, particularly when the features are relatively sparse.

This is somewhat similar to how multiple signals can occupy the same communication channel without being identical, provided that the receiver can distinguish their underlying patterns.

In mechanistic interpretability, this creates a serious problem.

If meaningful features are distributed across multiple neurons, inspecting individual neurons may reveal very little about the actual concepts being represented.

In their 2023 paper, *Towards Monosemanticity: Decomposing Language Models With Dictionary Learning*, Anthropic researchers explored this problem and demonstrated that a layer with 512 neurons could be decomposed into more than 4,000 features.

These features corresponded to patterns such as DNA sequences, legal language, HTTP requests, Hebrew text and nutrition statements.

The interesting part?

Many of these patterns were not readily visible by inspecting individual neurons in isolation.

[Read the original research](https://www.anthropic.com/research/towards-monosemanticity-decomposing-language-models-with-dictionary-learning).

So, we need something better than simply observing neuron activations.

We need to discover the underlying features that those neurons collectively represent.

And this is where **SPARSE AUTOENCODERS** enter the picture.

### 3. SPARSE AUTOENCODERS: TRYING TO SEPARATE THE ENTANGLED FEATURES

Before getting into sparse autoencoders, let's quickly understand what an autoencoder does.

An autoencoder is a neural network designed to learn a compressed representation of its input and reconstruct the original input from that representation.

It generally consists of two major components:

1. **Encoder:** Converts the input into a latent representation.
2. **Decoder:** Reconstructs the input from that latent representation.

Now, consider feeding an autoencoder the activation vector from a particular layer of a trained language model.

Our objective is to decompose that activation into a collection of potentially more interpretable features.

But there is an additional requirement.

We want only a small number of these learned features to activate for a particular input.

Why?

Because encouraging sparse activations can make it easier to distinguish which features are responsible for representing a particular pattern.

This gives us a Sparse Autoencoder (SAE).

Let's understand its mathematical formulation.

Let $h$ represent an activation vector extracted from a neural network.

The encoder transforms it into a sparse feature representation:

$$
z=\text{ReLU}(W_{enc}(h-b_{dec})+b_{enc})
$$

Here:

- $h$ is the original activation vector.
- $W_{enc}$ represents the encoder weights.
- $b_{enc}$ is the encoder bias.
- $b_{dec}$ is the decoder bias.
- $z$ represents the learned sparse feature activations.

The decoder then attempts to reconstruct the original activation:

$$
\hat{h}=W_{dec}z+b_{dec}
$$

Now, we have two important objectives:

1. Reconstruct the original activation as accurately as possible.
2. Encourage sparsity in the learned feature activations.

A commonly used training objective combines reconstruction loss with an L1 sparsity penalty:

$$
\mathcal{L}=
\|h-\hat{h}\|_2^2+
\lambda\|z\|_1
$$

The first term penalizes reconstruction errors.

The second term encourages the model to use fewer active features.

$\lambda$ controls the trade-off between reconstruction quality and sparsity.

And that's the fundamental intuition behind sparse autoencoders!

We are essentially training another neural network to uncover a more interpretable representation of the activations produced by the original network.

But wait.

Does discovering an interpretable feature automatically mean that we have discovered exactly what the original model represents internally?

Not quite!

SAEs learn a decomposition under specific architectural and optimization assumptions. Their features are useful candidate representations, but they are not guaranteed to be the unique or complete ground truth of the original network.

We will come back to why this matters.

For now, let's understand what happens after discovering these features.

### 4. FROM INDIVIDUAL FEATURES TO COMPUTATIONAL CIRCUITS

This is where mechanistic interpretability gets REALLY interesting.

Suppose we have successfully identified a feature that activates in response to references to a particular programming concept.

Does that mean we understand how the model uses that information?

No.

Identifying a feature tells us something about what information is represented.

But understanding how that information influences a prediction requires studying the interactions between multiple internal components.

And that brings us to **CIRCUITS**.

A circuit is a collection of interacting computational components that collectively implement a particular behaviour.

These components can include:

- Attention heads.
- MLPs (Multi-Layer Perceptrons).
- Individual neurons.
- Learned features.
- Connections through which information flows.

To understand this, let's quickly revisit the architecture of a Transformer.

#### A. THE RESIDUAL STREAM: THE SHARED INFORMATION SPACE

Inside a Transformer, the residual stream acts as a shared representation space through which information is passed between layers.

Attention blocks and MLP blocks both read information from this stream and contribute their computations back to it.

Think of it as a shared workspace.

Different components can read existing information, transform it, add new information, and make the resulting representation available to subsequent components.

#### B. ATTENTION HEADS: ROUTING INFORMATION

Attention heads determine how information from different token positions is incorporated into the current representation.

The fundamental attention operation can be expressed as:

$$
Attention(Q,K,V)=
softmax\left(\frac{QK^T}{\sqrt{d_k}}\right)V
$$

Here:

- $Q$ represents Queries.
- $K$ represents Keys.
- $V$ represents Values.
- $d_k$ is the dimensionality of the key vectors.

Queries and Keys determine the attention scores, while Values carry the information aggregated according to those scores.

Now, individual attention heads can develop specialized computational roles.

For example, some heads may identify previous token occurrences, move information between positions, or contribute to copying patterns.

#### C. MLPS: TRANSFORMING REPRESENTATIONS

An MLP block processes the representation at each token position through learned transformations and nonlinearities.

While attention provides a mechanism for exchanging information across token positions, MLPs provide another mechanism for transforming the information stored in the representation.

Of course, the actual computation is considerably more involved than these descriptions. But this gives us a starting point.

Now, here's where the combination becomes fascinating.

Individual attention heads and MLPs can interact across multiple layers to implement a larger computational algorithm.

Can we identify one such algorithm inside an actual Transformer?

Absolutely!

#### THE INDUCTION HEAD: A BEAUTIFUL EXAMPLE OF LEARNED COMPUTATION

One of the most famous discoveries in mechanistic interpretability is the **INDUCTION HEAD**.

In 2021, researchers at Anthropic introduced a mathematical framework for understanding Transformer circuits and identified induction heads as a mechanism that contributes to in-context learning in small attention-only Transformers.

Let's understand the intuition.

Consider a sequence:

A B ... A

Now, what would we expect the model to predict next?

Quite often, B.

Why?

Because it has encountered A previously, followed by B, and can use that earlier pattern to predict what comes after the repeated A.

An induction head can implement a mechanism that approximately does this:

1. Identify the current token.
2. Search earlier positions for a matching occurrence of that token.
3. Attend to the token that followed the previous occurrence.
4. Use the retrieved information to influence the next-token prediction.

Interestingly, this behaviour can involve two cooperating attention heads.

A previous-token head helps establish a shifted representation of the token sequence, and an induction head uses that information to identify earlier repetitions and retrieve the following token.

This is not merely a head that attends to similar words.

It is a computational pattern that helps implement an algorithm.

The researchers found that these mechanisms emerged in two-layer attention-only Transformers, providing an important demonstration of how learned in-context behaviour can arise from interactions between attention heads.

[Explore A Mathematical Framework for Transformer Circuits](https://transformer-circuits.pub/2021/framework).

Now, think about what we just accomplished.

We moved from observing a model's prediction to identifying a specific computational mechanism that helps explain how that prediction is generated.

But how do we know that the mechanism we discovered is actually responsible for the behaviour?

This is perhaps the most important question in mechanistic interpretability.

### 5. CORRELATION IS NOT CAUSATION. EVEN INSIDE A NEURAL NETWORK!

Suppose we identify a feature that activates whenever a model produces a particular type of response.

Can we immediately conclude that the feature causes the response?

No!

It might simply be correlated with the behaviour.

For an explanation to become convincing, we need to investigate what happens when we deliberately modify the internal computation.

This is where **CAUSAL INTERVENTIONS** become essential.

Two particularly useful techniques are ablation and activation patching.

#### A. ABLATION

Imagine identifying an attention head that appears to contribute to a specific behaviour.

We can temporarily remove or suppress its contribution during a forward pass and observe how the model behaves.

If removing that component significantly changes the target behaviour, it provides evidence that the component contributes causally to the computation.

However, we need to be careful.

Removing a component can affect other computations too. A change in output does not automatically reveal the complete role of that component.

We need controlled experiments.

#### B. ACTIVATION PATCHING

This is particularly interesting.

Imagine running a model on two prompts:

**Clean prompt:** A prompt that successfully produces the behaviour we want to understand.

**Corrupted prompt:** A modified prompt where that behaviour is disrupted.

Now, we record the internal activations from the clean run.

During another forward pass using the corrupted prompt, we replace the activation of a selected component with its corresponding activation from the clean run.

Then, we observe the output.

If the original behaviour is partially or completely restored, we have evidence that the selected internal component contributes to that behaviour.

This allows us to investigate causal relationships between internal activations and model outputs.

Notice how we have moved beyond simply observing which neurons activate.

We are now performing controlled experiments on the network itself.

In their 2022 paper, *Interpretability in the Wild: A Circuit for Indirect Object Identification in GPT-2 Small*, Kevin Wang and colleagues investigated how a Transformer performs a task involving the identification of the indirect object in a sentence.

Their analysis identified a circuit involving 26 attention heads grouped into seven major classes.

Importantly, they evaluated their proposed explanation using criteria such as faithfulness, completeness and minimality, while also documenting gaps in their understanding.

[Read the original research](https://arxiv.org/abs/2211.00593).

And this is exactly what makes mechanistic interpretability so interesting.

**A good explanation should not merely describe what we think a model is doing. It should survive experiments designed to prove that explanation wrong.**

### 6. CAN WE DO THIS WITH ACTUAL LARGE LANGUAGE MODELS?

So far, we have explored several mechanisms using relatively small Transformers and carefully selected behaviours.

But what about modern, production-grade language models?

Are we actually capable of investigating their internal computations?

The research has made some fascinating progress.

#### MAPPING FEATURES INSIDE CLAUDE

In May 2024, Anthropic published *Scaling Monosemanticity: Extracting Interpretable Features from Claude 3 Sonnet*.

The researchers used sparse autoencoder-based methods to identify millions of features in the internal activations of Claude 3 Sonnet.

These included features associated with:

- Particular people and geographical locations.
- Scientific concepts and disciplines.
- Programming syntax.
- Abstract concepts such as bugs in code and gender bias.

Some features even responded across different languages and modalities.

For example, a feature associated with the Golden Gate Bridge activated in response to references to the bridge in different languages and even an image of it.

This was a significant step towards studying internal representations in a large deployed language model.

But there was an important limitation acknowledged by the researchers themselves.

Identifying features does not automatically tell us how the model uses those features.

We had started discovering the vocabulary of the network without yet understanding the complete grammar through which that vocabulary was used.

[Explore the research](https://www.anthropic.com/research/mapping-mind-language-model).

#### CIRCUIT TRACING: MOVING FROM FEATURES TO THEIR INTERACTIONS

In March 2025, Anthropic published another particularly interesting contribution: *Circuit Tracing: Revealing Computational Graphs in Language Models*.

The work introduced methods for constructing attribution graphs that represent how information flows through a model for a particular prompt.

One of the key ideas was to use cross-layer transcoders to construct an interpretable replacement model that approximates the computations performed by the original model's MLP layers.

Researchers could then investigate how learned features influence one another and ultimately contribute to output predictions.

And the companion study, *On the Biology of a Large Language Model*, presented some fascinating case studies involving Claude 3.5 Haiku.

For example:

1. **Multilingual representations:** Researchers found evidence that the model sometimes processes different languages through a shared conceptual representation space.

2. **Planning ahead:** In a poetry experiment, the model appeared to consider potential rhyming words several tokens before producing them.

3. **Reasoning under misleading information:** In a mathematical problem, researchers observed the model producing a plausible-sounding argument that agreed with an incorrect hint rather than following the correct mathematical reasoning.

These are fascinating observations because they provide insight into computational processes that cannot be inferred simply by looking at the final generated text.

However, an important qualification!

These studies investigated specific prompts and behaviours. The researchers explicitly acknowledged that their methods captured only a fraction of the model's total computation, and that some apparent mechanisms could reflect artifacts introduced by the interpretability tools themselves.

We are beginning to see inside these systems, but we are nowhere near understanding everything happening within them.

[Read the circuit-tracing paper](https://transformer-circuits.pub/2025/attribution-graphs/methods.html).

[Explore the companion study](https://transformer-circuits.pub/2025/attribution-graphs/biology.html).

### 7. SO, HAVE WE ACTUALLY SOLVED THE BLACK BOX PROBLEM?

Not even close!

And I think this is the part we need to discuss rather than get carried away by the breakthroughs.

Mechanistic interpretability has made significant progress, but several fundamental challenges remain.

**1. Feature Splitting and Absorption**

Sparse autoencoders don't necessarily discover one unique, definitive representation of every concept.

A feature might split into several more specific features depending on the training objective, dictionary size and other design choices.

Some features can also become absorbed into other features, complicating the interpretation.

**2. Reconstruction Errors**

A sparse autoencoder attempts to reconstruct the original neural activations.

However, it cannot always capture every component of the original computation.

The unexplained portion of the activation is important. If relevant information is missing, the resulting explanation may be incomplete.

**3. Circuit Complexity**

Even if we successfully identify individual features, understanding every interaction between them is another challenge.

The number of possible interactions grows rapidly, and a small, understandable circuit may explain only a fraction of the behaviour being investigated.

**4. Mechanistic Faithfulness**

Perhaps the most important question:

Does the explanation describe the computation performed by the original network, or does it merely describe an approximation that produces similar outputs?

A replacement model can be interpretable and still fail to reproduce important internal mechanisms of the original.

**5. Generalization of Explanations**

A circuit discovered for one carefully selected prompt does not necessarily explain the same behaviour across every possible input.

We need explanations that remain valid beyond individual examples.

A 2026 survey by Kowalska and Kwaśnicka, *Unboxing the Black Box: A Survey on Mechanistic Interpretability for Algorithmic Understanding of Neural Networks*, discusses these challenges and the need for more systematic evaluation.

Another 2026 survey examining 138 studies on sparse autoencoders emphasizes an especially important distinction between four outcomes:

- Recoverability: Can we recover the underlying features?
- Semantic interpretability: Can we meaningfully understand what those features represent?
- Mechanistic faithfulness: Does the explanation reflect the original model's actual computation?
- Behavioral utility: Can the discovered information be used meaningfully?

These are related, but they are not interchangeable.

An interpretable feature is not automatically a causally important feature. A causally important feature is not automatically a complete explanation of a model's behaviour.

And that is precisely why this research remains so challenging.

[Read the 2026 mechanistic interpretability survey](https://link.springer.com/article/10.1007/s10994-026-07129-4).

[Explore the 2026 sparse autoencoder survey](https://arxiv.org/abs/2610.20139).

### THE FINAL QUESTION

I want to end with something worth thinking about.

We have spent years improving neural networks by making them deeper, wider, faster and more capable.

We have learned how to optimize millions of parameters, train models on enormous datasets, and build systems that perform tasks we once thought required human-level reasoning.

But somewhere along this journey, we created systems whose internal computational mechanisms became increasingly difficult for us to understand.

And perhaps that is one of the most interesting contradictions in modern AI.

**We are becoming increasingly capable of building intelligence that we are not yet equally capable of understanding.**

Mechanistic interpretability is an attempt to close that gap.

Not by asking a model to explain itself in words. Not by accepting an attention heatmap as proof of understanding. Not by assigning human-like meanings to arbitrary neurons.

But by investigating its internal representations, reconstructing the computational pathways between them, and experimentally testing whether those pathways actually produce the behaviours we observe.

I find this direction particularly fascinating because it changes our relationship with neural networks.

We stop treating them merely as functions that map inputs to outputs.

We start treating them as computational systems whose internal algorithms can be studied, questioned, and potentially reverse engineered.

And perhaps the most important breakthrough won't be the discovery of one more feature, one more circuit, or one more interpretable neuron.

It will be the point at which our explanations become rigorous enough that we can distinguish between what a neural network appears to be doing and what it is actually computing.

**Because building a machine that produces intelligent outputs is one achievement. Understanding the mechanisms that make those outputs possible is an entirely different one.**

And I think we have only just begun the second.

---

### REFERENCES AND FURTHER READING

1. Elhage, N. et al. (2021). [A Mathematical Framework for Transformer Circuits](https://transformer-circuits.pub/2021/framework). Transformer Circuits Thread.

2. Wang, K. et al. (2022). [Interpretability in the Wild: A Circuit for Indirect Object Identification in GPT-2 Small](https://arxiv.org/abs/2211.00593).

3. Bricken, T. et al. (2023). [Towards Monosemanticity: Decomposing Language Models With Dictionary Learning](https://www.anthropic.com/research/towards-monosemanticity-decomposing-language-models-with-dictionary-learning).

4. Huben, R. et al. (2024). [Sparse Autoencoders Find Highly Interpretable Features in Language Models](https://proceedings.iclr.cc/paper_files/paper/2024/hash/1fa1ab11f4bd5f94b2ec20e794dbfa3b-Abstract-Conference.html). ICLR.

5. Templeton, A. et al. (2024). [Scaling Monosemanticity: Extracting Interpretable Features from Claude 3 Sonnet](https://transformer-circuits.pub/2024/scaling-monosemanticity/).

6. Ameisen, E. et al. (2025). [Circuit Tracing: Revealing Computational Graphs in Language Models](https://transformer-circuits.pub/2025/attribution-graphs/methods.html).

7. Lindsey, J. et al. (2025). [On the Biology of a Large Language Model](https://transformer-circuits.pub/2025/attribution-graphs/biology.html).

8. Kowalska, B. and Kwaśnicka, H. (2026). [Unboxing the Black Box: A Survey on Mechanistic Interpretability for Algorithmic Understanding of Neural Networks](https://link.springer.com/article/10.1007/s10994-026-07129-4).

9. Lamsiyah, S. et al. (2026). [Sparse Autoencoders for Mechanistic Interpretability in NLP: A Critical Survey of Recoverability, Interpretability, and Utility](https://arxiv.org/abs/2610.20139).

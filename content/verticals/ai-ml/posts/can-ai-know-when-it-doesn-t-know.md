---
title: Can AI Know When It Doesn't Know?
date: '2026-12-14'
author: Swathi Baskar
authorUsername: SwathiiBaskar
authorAvatar: 'https://github.com/SwathiiBaskar.png'
summary: >-
  Understand why AI models can be confidently wrong, and explore uncertainty
  estimation and model calibration. Discover techniques for building more
  trustworthy AI systems.
targetPortals:
  - main-portal
  - ai-ml-portal
vertical: ai-ml
coverImage: /uploads/1797262096039-image.webp
tags:
  - ai-ml
  - UncertainityEstimation
---
### Uncertainty Estimation, Model Calibration and the Science of Trustworthy Predictions

An AI model predicts that an image belongs to a particular class. The prediction probability? 99%.

Sounds impressive, right?

Now, what if I told you that the prediction was wrong?

And what if this wasn't an isolated incident, but a recurring pattern where the model confidently makes incorrect predictions, even when the input is something it has barely encountered before?

We have spent years teaching machines how to recognize patterns, classify objects, generate responses, and make predictions. We have made them increasingly accurate, increasingly capable, and increasingly convincing.

But there is a rather interesting question we don't discuss enough.

**What happens when an AI model doesn't know the answer? More importantly, can it recognize that it doesn't know?**

I want to take a step back here. Because before discussing how we can make AI systems trustworthy, we need to understand something fundamental about the predictions they produce.

A prediction is not necessarily an indication of certainty.

And a high confidence score is certainly not a certificate of correctness.

Let's break this down!

### 1. ACCURACY IS NOT THE ENTIRE STORY

Consider two classification models, Model A and Model B.

Both are evaluated on 1,000 unseen images. Both correctly classify 930 images.

Their accuracy is identical: 93%.

Now, let's look beyond accuracy.

Whenever Model A assigns a confidence of approximately 90% to a prediction, around 90% of those predictions turn out to be correct.

Model B, however, assigns similar confidence scores, but only 65% of those predictions are actually correct.

Which model would you trust?

Obviously, Model A.

But here's something interesting. A conventional accuracy comparison would place both models at exactly the same level.

This is where we encounter a concept called **PROBABILITY CALIBRATION**.

Accuracy answers:

How often is my model correct?

Calibration answers an entirely different question:

When my model says it is 90% confident, is it actually correct approximately 90% of the time?

Mathematically, for a classification model, we can express ideal top-label calibration as:

$$
P(\hat{Y}=Y \mid \hat{P}_{\max}=p) \approx p
$$

Here,

- $\hat{Y}$ represents the predicted class.
- $Y$ represents the actual class.
- $\hat{P}_{\max}$ represents the confidence assigned to the predicted class.
- $p$ represents a particular confidence level.

Let's say a model makes 1,000 predictions with confidence close to 0.8.

If it is well calibrated, approximately 800 of those predictions should be correct.

Notice that we are not expecting every individual prediction to be correct. We are looking at whether the probability estimates correspond to actual outcomes across a collection of predictions.

**A well-calibrated model does not promise that it will never be wrong. It promises that its confidence is statistically meaningful.**

And that distinction is extremely important.

### 2. BUT WHERE DOES THIS CONFIDENCE COME FROM?

You might now be wondering, how exactly does a neural network even produce a confidence score?

Let's get into the internals.

Consider a classification neural network. After processing an input through its layers, it produces a set of values called LOGITS.

These are raw, unnormalized scores associated with the possible classes.

Suppose our model is trying to classify an image into three categories:

- Cat
- Dog
- Rabbit

The network might produce:

$$
z=[5.2,\ 2.1,\ 0.8]
$$

These values are not probabilities. They can be negative, positive, and are not required to sum to one.

So how do we convert them into something that resembles a probability distribution?

Enter **SOFTMAX**.

For a logit \(z_i\), softmax computes:

$$
P(y=i\mid x)=
\frac{e^{z_i}}{\sum_{j=1}^{K}e^{z_j}}
$$

This transforms the logits into normalized values between 0 and 1, where all class probabilities sum to 1.

For our example, the resulting distribution would assign most of its probability to the Cat class.

Seems straightforward!

But here is where we need to be careful.

Softmax guarantees normalization. It does NOT guarantee calibration.

A model can produce:

Cat: 0.98

Dog: 0.01

Rabbit: 0.01

But this does not automatically mean that predictions made with 98% confidence will actually be correct 98% of the time.

The softmax function is performing a mathematical transformation on the network's output. It has no independent mechanism that verifies whether the model's confidence corresponds to reality.

This is one of the reasons modern neural networks can be surprisingly overconfident.

In their 2017 paper, *On Calibration of Modern Neural Networks*, Chuan Guo and colleagues demonstrated that modern neural networks can be poorly calibrated. Their experiments also showed that architectural choices such as network depth and width influence calibration.

[Read the original ICML 2017 paper](https://proceedings.mlr.press/v70/guo17a.html).

So, we have established something important:

**Producing a probability distribution and producing a trustworthy probability distribution are two entirely different things.**

### 3. NOT ALL UNCERTAINTY IS THE SAME!

Now comes one of my favourite concepts in uncertainty estimation.

Imagine you ask an AI vision system to identify an object in an image.

The image is extremely blurry. The object is partially obscured, and even a human observer might struggle to identify it.

Now consider another situation.

You show the same system an object that belongs to a category it has never encountered during training.

Both situations could result in an uncertain prediction.

But are they uncertain for the same reason?

Absolutely not!

In Bayesian Deep Learning, uncertainty is commonly discussed through two major categories.

#### A. ALEATORIC UNCERTAINTY

Aleatoric uncertainty is the uncertainty inherent in the observations themselves.

It arises from noise, ambiguity, measurement limitations, and randomness within the data.

For example:

- A blurry image that destroys important visual information.
- A partially occluded object.
- Noise introduced by a physical sensor.
- Two classes that are genuinely difficult to distinguish using the available features.

Think about it this way.

Even if we collected millions of additional training samples, the information missing from that particular blurry image would still be missing.

We might improve our predictions using better contextual information, but we cannot magically recover information that was never captured.

That is the important distinction.

**Aleatoric uncertainty originates from the data.**

#### B. EPISTEMIC UNCERTAINTY

Epistemic uncertainty, on the other hand, arises from what the model does not adequately know.

Consider a model trained primarily on images of cars, buses, motorcycles, and bicycles.

Now, imagine showing it an entirely unfamiliar vehicle design.

The model has limited experience with that region of the feature space.

Its uncertainty arises from limitations in the knowledge acquired during training.

Unlike aleatoric uncertainty, epistemic uncertainty can potentially be reduced by collecting more representative training data, improving the model, or acquiring additional information.

**Epistemic uncertainty originates from limitations in the model's learned knowledge.**

The distinction can be summarized as:

| Aleatoric | Epistemic |
|---|---|
| Uncertainty in observations | Uncertainty in the model |
| Inherent data noise | Limited knowledge |
| Not fully eliminated by more data | Can potentially be reduced with more representative data |
| Example: Blurry image | Example: Unseen object category |

This distinction was explored extensively by Alex Kendall and Yarin Gal in their NeurIPS 2017 paper, *What Uncertainties Do We Need in Bayesian Deep Learning for Computer Vision?*

[Read the original NeurIPS paper](https://proceedings.neurips.cc/paper_files/paper/2017/hash/2650d6089a6d640c5e85b2b88265dc2b-Abstract.html).

Now, here's a thought worth considering.

What if a model is uncertain because the world has changed, but it doesn't recognize that change?

That brings us to another important challenge: DISTRIBUTION SHIFT.

#### C. WHEN THE WORLD STOPS RESEMBLING THE TRAINING DATA

Machine learning models learn from the distribution of data they are exposed to.

But deployment environments are rarely as predictable as training datasets.

Consider a model trained using images captured under daylight conditions.

During deployment, it encounters:

- Night-time images.
- Unusual weather conditions.
- Different camera characteristics.
- New object orientations.
- Environmental conditions that were poorly represented during training.

The relationship between the training distribution and the deployment distribution may no longer hold.

We can represent this broadly as:

$$
P_{train}(X,Y)\neq P_{test}(X,Y)
$$

This is commonly referred to as distribution shift.

Now, one might naturally expect the model to become uncertain when it encounters unfamiliar inputs.

But this is not guaranteed.

A neural network can assign extremely high softmax confidence to an input that lies far outside its training distribution.

And that is precisely what makes this problem dangerous.

The model doesn't necessarily recognize that it is operating outside the conditions under which its predictions were validated.

A confidence score that was meaningful on the validation distribution may no longer deserve the same interpretation after deployment.

So, we need something beyond accuracy. We need methods that help us quantify, evaluate, and manage uncertainty.

### 4. HOW DO WE ACTUALLY MEASURE WHETHER A MODEL IS CALIBRATED?

Remember our earlier example?

A model assigns 80% confidence to a group of predictions. Approximately 80% should be correct.

How do we verify this experimentally?

One commonly used approach is a **RELIABILITY DIAGRAM**.

The idea is surprisingly intuitive.

We divide predictions into multiple confidence intervals, or bins.

| &nbsp;&nbsp;Confidence bin&nbsp;&nbsp; | &nbsp;&nbsp;Average confidence&nbsp;&nbsp; | &nbsp;&nbsp;Actual accuracy&nbsp;&nbsp; |
|:---:|:---:|:---:|
| &nbsp;50% to 60%&nbsp; | &nbsp;55%&nbsp; | &nbsp;48%&nbsp; |
| &nbsp;60% to 70%&nbsp; | &nbsp;65%&nbsp; | &nbsp;59%&nbsp; |
| &nbsp;70% to 80%&nbsp; | &nbsp;75%&nbsp; | &nbsp;72%&nbsp; |
| &nbsp;80% to 90%&nbsp; | &nbsp;85%&nbsp; | &nbsp;72%&nbsp; |
| &nbsp;90% to 100%&nbsp; | &nbsp;95%&nbsp; | &nbsp;81%&nbsp; |

These are hypothetical values for illustration.

For a perfectly calibrated model, the observed accuracy should approximately match the average confidence within each bin.

A reliability diagram plots these two quantities against each other.

If the model's predictions fall along the diagonal \(y=x\), it indicates good calibration.

If the points fall below the diagonal, the model is overconfident.

If they fall above the diagonal, it is underconfident.

This gives us a visual understanding of how trustworthy its probability estimates are.

### EXPECTED CALIBRATION ERROR (ECE)

We can also quantify the difference using Expected Calibration Error.

A commonly used formulation is:

$$
ECE=\sum_{m=1}^{M}
\frac{|B_m|}{n}
\left|
acc(B_m)-conf(B_m)
\right|
$$

Where:

Where:

- $M$ is the number of confidence bins.
- $B_m$ represents the predictions belonging to bin $m$.
- $n$ is the total number of predictions.
- $acc(B_m)$ is the actual accuracy of that bin.
- $conf(B_m)$ is the average confidence of that bin.

Essentially, we calculate the difference between what the model claimed and what actually happened, and aggregate those differences across the bins.

A lower ECE generally indicates better calibration under the chosen binning scheme.

However, there is an important catch here!

ECE is not a perfect measurement of calibration. Its value depends on how we construct the bins, and a single aggregate score can hide miscalibration within individual classes or subgroups.

This is why researchers also examine class-conditional calibration, reliability diagrams, negative log-likelihood and proper scoring rules such as the Brier score.

Even these metrics need to be interpreted carefully. For instance, the Brier score measures more than calibration alone. It also reflects the model's ability to distinguish between outcomes.

The broader takeaway?

**Never let a single evaluation metric convince you that you understand the entire behaviour of a model.**

### 5. CAN WE FIX AN OVERCONFIDENT MODEL?

Yes! And one of the most interesting approaches is called TEMPERATURE SCALING.

Before getting into it, let's quickly revisit softmax.

Recall:

$$
P(y=i\mid x)=
\frac{e^{z_i}}{\sum_j e^{z_j}}
$$

Temperature scaling modifies this equation by introducing a temperature parameter \(T\).

$$
P(y=i\mid x)=
\frac{e^{z_i/T}}{\sum_j e^{z_j/T}}
$$

Now, what exactly does this temperature do?

When $T>1$, the logits are divided by a larger value.

This makes the resulting probability distribution softer, reducing excessive confidence in the predicted class.

When $0<T<1$, the distribution becomes sharper, increasing confidence.

But who decides the value of \(T\)?

We learn it using a separate held-out calibration dataset by minimizing the negative log-likelihood of the calibrated predictions.

Here's something particularly interesting.

Temperature scaling does not change which class receives the highest probability. It only changes the distribution of probabilities.

Why?

Because dividing every logit by the same positive temperature preserves their relative ordering.

Therefore, the predicted class and top-1 classification accuracy remain unchanged.

We have essentially modified how confidently the model expresses its existing predictions without changing its actual class decisions.

Guo et al. demonstrated that this relatively simple technique can be surprisingly effective across several classification settings.

However, temperature scaling is not magic.

A single global temperature cannot fix every form of miscalibration. It cannot correct a fundamentally incorrect classifier, and calibration learned on one distribution may become unreliable after a significant distribution shift.

So, calibration is not a one-time checkbox. It is something that needs to be evaluated against the environment in which the model operates.

### 6. WHAT IF THE MODEL SIMPLY REFUSES TO ANSWER?

Now, this is where things become interesting!

We have discussed how to estimate uncertainty and calibrate confidence.

But what should a model actually DO when it is uncertain?

Should it still produce a prediction?

Not necessarily.

In fact, one of the most important concepts in trustworthy machine learning is **SELECTIVE PREDICTION**.

The idea is that a model should be allowed to abstain from making a prediction when its confidence is insufficient.

Think about a medical decision-support system.

If the system detects that a particular scan is significantly different from the data it was trained on, it could flag the case for human review instead of automatically producing a definitive classification.

This introduces two important quantities:

**Coverage:** The proportion of inputs for which the model actually makes predictions.

**Selective Risk:** The error rate among the predictions that the model chooses to make.

There is an inherent trade-off.

If we increase the confidence threshold, the model abstains on more inputs. Coverage decreases, but the remaining predictions may become more reliable.

This relationship is studied using risk-coverage curves.

Research such as *SelectiveNet: A Deep Neural Network with an Integrated Reject Option* by Geifman and El-Yaniv explores architectures that explicitly learn when to predict and when to reject.

[Read the ICML 2019 paper](https://proceedings.mlr.press/v97/geifman19a.html).

And then we have another fascinating technique.

### CONFORMAL PREDICTION

Instead of always returning one predicted class, what if our model could return a set of plausible classes?

For example, instead of saying:

"The object is a cat."

It returns:

"The object is either a cat or a fox."

Now, how does this help?

Conformal prediction uses a separate calibration dataset to construct prediction sets or intervals with a statistically controlled coverage guarantee.

For instance, under the required exchangeability assumption, a conformal predictor can be constructed to achieve at least 90% marginal coverage.

In simple terms, across future exchangeable examples, the prediction sets will contain the true labels at least approximately 90% of the time, with the standard method providing a finite-sample guarantee of the marginal coverage level.

Notice something important.

This guarantee does not mean that every individual prediction has a 90% probability of being correct. Nor does it guarantee 90% coverage for every subgroup.

And if the data distribution changes significantly, the assumptions behind the guarantee may no longer hold.

Another limitation is that the prediction sets may become unnecessarily large, making them less useful for actual decisions.

So, conformal prediction doesn't magically make an inaccurate model accurate. It gives us a framework for controlling prediction uncertainty under clearly defined assumptions.

For anyone interested in exploring this further, Tim Kaiser and Philipp Herzog published an excellent tutorial on distribution-free uncertainty quantification using conformal prediction in 2025.

[Read the 2025 tutorial](https://doi.org/10.1177/25152459251380452).

### 7. AND THEN CAME LARGE LANGUAGE MODELS!

We have discussed uncertainty in the context of classification models.

But how does this problem translate into the world of Large Language Models?

Consider asking an LLM:

"Who discovered a particular scientific phenomenon?"

The model responds with a beautifully structured explanation, gives a name, provides a date, and sounds absolutely certain.

Except that the answer is wrong.

You ask it again, and it responds with the same level of confidence.

Now, here's an important distinction.

An LLM generates text by modelling probability distributions over the next token, conditioned on the preceding context.

At each generation step, the model estimates probabilities for possible next tokens.

However, the probability assigned to a next token is NOT directly equivalent to the probability that the entire generated answer is factually correct.

A response can be linguistically coherent, contextually appropriate and still contain fabricated information.

And asking the model to append "I am 95% confident" does not automatically solve this problem.

A confidence statement expressed in natural language is not necessarily a statistically calibrated estimate of correctness.

This distinction has become an active area of research.

A particularly interesting paper from EMNLP 2025, *Calibrating Verbal Uncertainty as a Linear Feature to Reduce Hallucinations*, by Ziwei Ji and colleagues, investigates the relationship between verbal uncertainty and semantic uncertainty in LLMs.

Their work finds that the model's expressed uncertainty is only moderately correlated with its underlying semantic uncertainty. Interestingly, the mismatch between the two can be a better predictor of hallucinations than semantic uncertainty alone.

The researchers also demonstrate an inference-time intervention that reduces confidently expressed hallucinations in short-form answers by approximately 30% on average in their experiments.

[Read the EMNLP 2025 paper](https://aclanthology.org/2025.emnlp-main.187/).

And the research hasn't stopped there.

A July 2026 preprint titled *ConfidenceBench: Evaluating Confidence Calibration in Large Language Models* evaluates verbalized confidence across 15 frontier LLMs using a benchmark of 200 questions and the Brier score.

One of its interesting findings is that accuracy and confidence calibration can diverge substantially. The model with the highest accuracy is not necessarily the model with the best-calibrated confidence estimates.

It is worth noting that this is a relatively compact benchmark and should not be treated as a definitive ranking of all current models. But it highlights a very important point.

We need to evaluate not only whether an LLM generates the correct answer, but also whether its stated confidence deserves to be believed.

[Explore ConfidenceBench](https://arxiv.org/abs/2607.20526).

And perhaps this is one of the most important challenges in building trustworthy LLM-based systems today.

**We have made machines remarkably good at producing answers. We still need to make them remarkably good at recognizing when those answers should not be trusted.**

### 8. WHAT SHOULD WE ACTUALLY AIM FOR?

After exploring all these concepts, I think there is a fundamental shift we need to make in how we evaluate intelligent systems.

For years, we have primarily focused on improving predictive performance.

Higher accuracy. Lower loss. Better benchmark scores. Faster inference.

And all of these are important.

But when AI systems begin influencing decisions in medicine, autonomous systems, finance, scientific research and other sensitive domains, predictive performance alone is insufficient.

We need to start evaluating systems along several dimensions:

1. **Predictive Accuracy:** Does the model actually make correct predictions?

2. **Calibration:** Do its confidence estimates correspond to empirical correctness?

3. **Uncertainty Quantification:** Can it distinguish between uncertainty arising from noisy observations and uncertainty arising from limitations in its learned knowledge?

4. **Distributional Robustness:** Does it recognize when the deployment environment differs from the training environment?

5. **Selective Prediction:** Can it abstain, escalate or request human intervention when necessary?

6. **Continuous Monitoring:** Does its reliability remain intact as the underlying data and environment evolve?

And importantly, these should not be treated as independent evaluation checkboxes. They need to work together.

A model with excellent accuracy but poor calibration can mislead downstream decision systems.

A model that estimates uncertainty but cannot recognize distribution shifts may remain confidently wrong.

A model that can abstain but does not know when it should abstain has not solved the problem either.

Trustworthiness emerges from the entire system, not from a single probability score.

## THE FINAL QUESTION

I want to end where we started.

Can an AI know when it doesn't know?

I don't think we should interpret this as a question of whether machines can develop human-like self-awareness or experience doubt the way we do.

That is an entirely different discussion.

What we can engineer, measure and evaluate is whether a model can recognize the boundaries of its predictive capability, quantify its uncertainty, and behave appropriately when its knowledge is insufficient.

And to me, that is a much more meaningful direction for AI research.

Think about it.

We don't necessarily need machines that have an answer for everything.

We need machines that understand, in a mathematically measurable sense, when their answers are not reliable enough to act upon.

Because an incorrect prediction is a model failure.

But an incorrect prediction accompanied by unjustified certainty can become a system failure.

**Perhaps the next leap in artificial intelligence should not just be about making machines more capable of knowing. It should be about making them more capable of recognizing what they do not know.**

And that distinction could be what separates an impressive AI model from a genuinely trustworthy one.

---

### REFERENCES AND FURTHER READING

1. Guo, C., Pleiss, G., Sun, Y., and Weinberger, K. Q. (2017). [On Calibration of Modern Neural Networks](https://proceedings.mlr.press/v70/guo17a.html). ICML.

2. Kendall, A., and Gal, Y. (2017). [What Uncertainties Do We Need in Bayesian Deep Learning for Computer Vision?](https://proceedings.neurips.cc/paper_files/paper/2017/hash/2650d6089a6d640c5e85b2b88265dc2b-Abstract.html). NeurIPS.

3. Geifman, Y., and El-Yaniv, R. (2019). [SelectiveNet: A Deep Neural Network with an Integrated Reject Option](https://proceedings.mlr.press/v97/geifman19a.html). ICML.

4. Nixon, J. et al. (2019). [Measuring Calibration in Deep Learning](https://arxiv.org/abs/1904.01685).

5. Shafer, G., and Vovk, V. (2008). [A Tutorial on Conformal Prediction](https://jmlr.csail.mit.edu/papers/volume9/shafer08a/shafer08a.pdf). Journal of Machine Learning Research.

6. Ji, Z. et al. (2025). [Calibrating Verbal Uncertainty as a Linear Feature to Reduce Hallucinations](https://aclanthology.org/2025.emnlp-main.187/). EMNLP.

7. Kaiser, T., and Herzog, P. (2025). [A Tutorial on Distribution-Free Uncertainty Quantification Using Conformal Prediction](https://doi.org/10.1177/25152459251380452).

8. ffrench-Constant, M. et al. (2026). [ConfidenceBench: Evaluating Confidence Calibration in Large Language Models](https://arxiv.org/abs/2607.20526).
